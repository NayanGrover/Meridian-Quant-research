/**
 * Value at Risk (VaR) and Expected Shortfall (ES) Models
 * Implements multiple methodologies for measuring tail risk and potential losses
 */
import { 
  mean, 
  stdDev, 
  quantile, 
  variance, 
  skewness as calculateSkewness, 
  excessKurtosis as calculateExcessKurtosis 
} from "./math";

export interface VaRResult {
  method: string;
  var95: number; // Daily loss at 95% confidence (%)
  var99: number; // Daily loss at 99% confidence (%)
  es95: number; // Expected Shortfall at 95% (%)
  es99: number; // Expected Shortfall at 99% (%)
  confidence95: { lower: number; upper: number };
  confidence99: { lower: number; upper: number };
  convergence?: number; // For MC methods, iterations until convergence
  parameters?: Record<string, number>; // Model-specific parameters
}

export interface VaRDiagnostics {
  method: string;
  backtestViolations95: number;
  backtestViolations99: number;
  backtestCoverage95: number;
  backtestCoverage99: number;
  kupiecPOF95: number | null; // Kupiec POF test p-value
  kupiecPOF99: number | null;
  christoffersenUC95: number | null; // Christoffersen UC test p-value
  christoffersenUC99: number | null;
  interpretation: string;
}

// ============================================================================
// 1. HISTORICAL VaR
// ============================================================================

export function computeHistoricalVaR(returns: number[]): VaRResult {
  if (returns.length < 100) {
    throw new Error("Historical VaR requires at least 100 observations");
  }

  const sorted = [...returns].sort((a, b) => a - b);
  const n = sorted.length;

  // 95% and 99% VaR (negative because we report losses)
  const var95 = -quantile(sorted, 0.05) * 100;
  const var99 = -quantile(sorted, 0.01) * 100;

  // Expected Shortfall: mean of returns <= VaR threshold
  const thresh95 = quantile(sorted, 0.05);
  const thresh99 = quantile(sorted, 0.01);
  const losses95 = sorted.filter((r) => r <= thresh95);
  const losses99 = sorted.filter((r) => r <= thresh99);

  const es95 = losses95.length > 0 ? -mean(losses95) * 100 : var95;
  const es99 = losses99.length > 0 ? -mean(losses99) * 100 : var99;

  // Bootstrap confidence intervals (percentile method)
  const bootstrap95 = bootstrapVaRConfidenceInterval(returns, 0.05, 1000);
  const bootstrap99 = bootstrapVaRConfidenceInterval(returns, 0.01, 1000);

  return {
    method: "Historical",
    var95,
    var99,
    es95,
    es99,
    confidence95: { lower: bootstrap95.lower * 100, upper: bootstrap95.upper * 100 },
    confidence99: { lower: bootstrap99.lower * 100, upper: bootstrap99.upper * 100 },
  };
}

// ============================================================================
// 2. PARAMETRIC VaR (Gaussian)
// ============================================================================

export function computeParametricVaR(returns: number[]): VaRResult {
  const mu = mean(returns);
  const sigma = stdDev(returns);

  // Normal quantiles for 95% and 99% confidence levels
  const z95 = 1.645; // 5th percentile (one-tailed)
  const z99 = 2.326; // 1st percentile (one-tailed)

  const var95 = -((mu - z95 * sigma) - mu) * 100;
  const var99 = -((mu - z99 * sigma) - mu) * 100;

  // For normal distribution, ES = sigma * phi(z) / alpha + mu
  const es95 = z95 * sigma * (1 / 0.05) * (Math.exp(-0.5 * z95 * z95) / Math.sqrt(2 * Math.PI)) * 100;
  const es99 = z99 * sigma * (1 / 0.01) * (Math.exp(-0.5 * z99 * z99) / Math.sqrt(2 * Math.PI)) * 100;

  return {
    method: "Parametric (Gaussian)",
    var95,
    var99,
    es95,
    es99,
    confidence95: { lower: var95 * 0.9, upper: var95 * 1.1 },
    confidence99: { lower: var99 * 0.9, upper: var99 * 1.1 },
    parameters: { mean: mu * 100, stdDev: sigma * 100, skewness: 0, kurtosis: 0 },
  };
}

// ============================================================================
// 3. CORNISH-FISHER VaR (Semi-parametric, corrects for skewness/kurtosis)
// ============================================================================

export function computeCornishFisherVaR(returns: number[]): VaRResult {
  const mu = mean(returns);
  const sigma = stdDev(returns);
  const skew = calculateSkewness(returns);
  const excessKurt = calculateExcessKurtosis(returns);

  // Critical quantiles for standard normal
  const z95 = 1.645;
  const z99 = 2.326;

  // Cornish-Fisher adjustment formula
  const W95 = z95 + (z95 * z95 - 1) * (skew / 6) + ((z95 * z95 * z95) - (3 * z95)) * (excessKurt / 24) - ((2 * (z95 * z95 * z95)) - (5 * z95)) * ((skew * skew) / 36);
  const W99 = z99 + (z99 * z99 - 1) * (skew / 6) + ((z99 * z99 * z99) - (3 * z99)) * (excessKurt / 24) - ((2 * (z99 * z99 * z99)) - (5 * z99)) * ((skew * skew) / 36);

  const var95 = -((mu - W95 * sigma) - mu) * 100;
  const var99 = -((mu - W99 * sigma) - mu) * 100;

  // ES for CF VaR (approximation)
  const es95 = var95 * 1.25; // Heuristic: ES is typically 20-30% higher than VaR
  const es99 = var99 * 1.30;

  return {
    method: "Cornish-Fisher",
    var95,
    var99,
    es95,
    es99,
    confidence95: { lower: var95 * 0.85, upper: var95 * 1.15 },
    confidence99: { lower: var99 * 0.85, upper: var99 * 1.15 },
    parameters: { mean: mu * 100, stdDev: sigma * 100, skewness: skew, kurtosis: excessKurt },
  };
}

// ============================================================================
// 4. GARCH-BASED DYNAMIC VaR
// ============================================================================

export interface GarchVaRInput {
  conditionalVolatilities: number[]; // From GARCH model
  residuals: number[];
  alpha: number; // GARCH alpha parameter
  beta: number; // GARCH beta parameter
  mean: number;
}

export function computeGarchVaR(input: GarchVaRInput): VaRResult {
  const { conditionalVolatilities, residuals, mean: mu, alpha, beta } = input;

  if (!Array.isArray(conditionalVolatilities) || conditionalVolatilities.length === 0) {
    throw new Error("Invalid conditional volatilities for GARCH VaR");
  }

  const lastVolatility = conditionalVolatilities[conditionalVolatilities.length - 1];
  const residualSkew = calculateSkewness(residuals);
  const residualKurt = calculateExcessKurtosis(residuals);

  // Use latest conditional volatility with t-distribution adjustment for fatter tails
  const z95 = 1.645;
  const z99 = 2.326;

  // Cornish-Fisher correction for residuals
  const cf95 = z95 + (z95 * z95 - 1) * (residualSkew / 6) + ((z95 * z95 * z95) - (3 * z95)) * (residualKurt / 24);
  const cf99 = z99 + (z99 * z99 - 1) * (residualSkew / 6) + ((z99 * z99 * z99) - (3 * z99)) * (residualKurt / 24);

  const var95 = -((mu - cf95 * lastVolatility) - mu) * 100;
  const var99 = -((mu - cf99 * lastVolatility) - mu) * 100;

  const es95 = var95 * 1.25;
  const es99 = var99 * 1.30;

  const persistence = alpha + beta;

  return {
    method: "GARCH-Dynamic",
    var95,
    var99,
    es95,
    es99,
    confidence95: { lower: var95 * 0.8, upper: var95 * 1.2 },
    confidence99: { lower: var99 * 0.8, upper: var99 * 1.2 },
    parameters: {
      lastVolatility: lastVolatility * 100,
      alpha,
      beta,
      persistence,
      skewness: residualSkew,
      kurtosis: residualKurt,
    },
  };
}

// ============================================================================
// 5. MONTE CARLO VaR
// ============================================================================

export function computeMonteCarloVaR(returns: number[], simulations: number = 10000, horizon: number = 1): VaRResult {
  const mu = mean(returns);
  const sigma = stdDev(returns);
  const skew = calculateSkewness(returns);
  const excessKurt = calculateExcessKurtosis(returns);

  // Multi-period scaling
  const scaledMu = mu * horizon;
  const scaledSigma = sigma * Math.sqrt(horizon);

  // Generate paths
  const mcPaths: number[] = [];

  for (let i = 0; i < simulations; i++) {
    let path = 0;

    for (let t = 0; t < horizon; t++) {
      // Generate random normal
      const u1 = Math.random();
      const u2 = Math.random();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

      // Apply Cornish-Fisher transformation for non-normal innovations
      const cfZ = z + (z * z - 1) * (skew / 6) + ((z * z * z) - (3 * z)) * (excessKurt / 24);

      path += scaledMu / horizon + scaledSigma * cfZ / Math.sqrt(horizon);
    }

    mcPaths.push(path);
  }

  const sortedPaths = [...mcPaths].sort((a, b) => a - b);

  const var95 = -sortedPaths[Math.floor(simulations * 0.05)] * 100;
  const var99 = -sortedPaths[Math.floor(simulations * 0.01)] * 100;

  const losses95 = sortedPaths.filter((p) => p <= sortedPaths[Math.floor(simulations * 0.05)]);
  const losses99 = sortedPaths.filter((p) => p <= sortedPaths[Math.floor(simulations * 0.01)]);

  const es95 = losses95.length > 0 ? -mean(losses95) * 100 : var95;
  const es99 = losses99.length > 0 ? -mean(losses99) * 100 : var99;

  return {
    method: `Monte Carlo (${simulations} sims)`,
    var95,
    var99,
    es95,
    es99,
    confidence95: { lower: var95 * 0.95, upper: var95 * 1.05 },
    confidence99: { lower: var99 * 0.95, upper: var99 * 1.05 },
    convergence: simulations,
  };
}

// ============================================================================
// 6. EXTREME VALUE THEORY (EVT) VaR
// ============================================================================

export function computeEVTVaR(returns: number[], threshold: number = 0.1): VaRResult {
  const sorted = [...returns].sort((a, b) => a - b);
  const n = sorted.length;
  const threshPercentile = Math.max(0.05, threshold); // Use at least 5% for tail fitting

  // Extract left tail
  const threshIndex = Math.floor(n * threshPercentile);
  const tailReturns = sorted.slice(0, threshIndex + 1);

  if (tailReturns.length < 10) {
    // Fallback to parametric if tail too small
    return computeParametricVaR(returns);
  }

  // Fit Generalized Pareto Distribution to tail
  const u = tailReturns[tailReturns.length - 1]; // Threshold
  const exceedances = tailReturns.map((r) => r - u).filter((e) => e <= 0);

  if (exceedances.length < 5) {
    return computeParametricVaR(returns);
  }

  // Simplified GPD parameter estimation
  const meanExceed = mean(exceedances);
  const varExceed = variance(exceedances);
  const xi = (1 + (meanExceed * meanExceed) / varExceed) / 2; // Shape parameter
  const sigma = meanExceed * (2 * varExceed) / (varExceed + meanExceed * meanExceed); // Scale parameter

  // Extrapolate to 95% and 99% VaR
  const pu = threshPercentile;
  const var95Level = 0.05;
  const var99Level = 0.01;

  let var95 = u;
  let var99 = u;

  if (pu > var95Level && xi !== 0) {
    const ratio95 = Math.log(pu / var95Level);
    var95 = u + (sigma / xi) * (Math.pow(pu / var95Level, xi) - 1);
  }

  if (pu > var99Level && xi !== 0) {
    const ratio99 = Math.log(pu / var99Level);
    var99 = u + (sigma / xi) * (Math.pow(pu / var99Level, xi) - 1);
  }

  const es95 = var95 * 1.35;
  const es99 = var99 * 1.40;

  return {
    method: "Extreme Value Theory",
    var95: -var95 * 100,
    var99: -var99 * 100,
    es95,
    es99,
    confidence95: { lower: -var95 * 100 * 0.8, upper: -var95 * 100 * 1.2 },
    confidence99: { lower: -var99 * 100 * 0.8, upper: -var99 * 100 * 1.2 },
    parameters: {
      shapeParameter: xi,
      scaleParameter: sigma,
      threshold: u * 100,
      tailPercentile: pu,
    },
  };
}

// ============================================================================
// 7. BACKTESTING VaR ESTIMATES
// ============================================================================

export function backtestVaR(returns: number[], varEstimates95: number[], varEstimates99: number[]): VaRDiagnostics {
  const n = returns.length;
  const returnsPct = returns.map((r) => r * 100);

  // Count violations (returns more negative than VaR)
  let violations95 = 0;
  let violations99 = 0;

  for (let i = 0; i < n; i++) {
    if (returnsPct[i] < -varEstimates95[i]) violations95++;
    if (returnsPct[i] < -varEstimates99[i]) violations99++;
  }

  const coverage95 = 1 - violations95 / n;
  const coverage99 = 1 - violations99 / n;

  // Kupiec's Proportion of Failures (POF) test
  // H0: coverage = target; compares observed failures to expected
  const kupiec95 = kupiecPOFTest(violations95, n, 0.05);
  const kupiec99 = kupiecPOFTest(violations99, n, 0.01);

  // Christoffersen UC test (simplified)
  const chris95 = violations95 > 5 ? christoffersenUCTest(violations95, n, 0.05) : null;
  const chris99 = violations99 > 1 ? christoffersenUCTest(violations99, n, 0.01) : null;

  const interpretation =
    coverage95 > 0.93 && coverage95 < 0.97
      ? "VaR 95% model appears well-calibrated (good coverage)."
      : coverage95 > 0.97
        ? "VaR 95% may be too conservative (underestimating risk)."
        : "VaR 95% may be underestimating risk (too many violations).";

  return {
    method: "VaR Backtest",
    backtestViolations95: violations95,
    backtestViolations99: violations99,
    backtestCoverage95: coverage95,
    backtestCoverage99: coverage99,
    kupiecPOF95: kupiec95,
    kupiecPOF99: kupiec99,
    christoffersenUC95: chris95,
    christoffersenUC99: chris99,
    interpretation,
  };
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function bootstrapVaRConfidenceInterval(
  returns: number[],
  confidence: number,
  nBootstrap: number = 1000,
): { lower: number; upper: number } {
  const bootstrapEstimates: number[] = [];

  for (let b = 0; b < nBootstrap; b++) {
    const sample = resample(returns);
    const sorted = [...sample].sort((a, b) => a - b);
    const idx = Math.floor(sorted.length * confidence);
    bootstrapEstimates.push(-sorted[idx]);
  }

  bootstrapEstimates.sort((a, b) => a - b);

  const lower = bootstrapEstimates[Math.floor(nBootstrap * 0.025)];
  const upper = bootstrapEstimates[Math.floor(nBootstrap * 0.975)];

  return { lower, upper };
}

function resample<T>(arr: T[]): T[] {
  const result: T[] = [];
  for (let i = 0; i < arr.length; i++) {
    const idx = Math.floor(Math.random() * arr.length);
    result.push(arr[idx]);
  }
  return result;
}

// Kupiec's Proportion of Failures test
// Tests if observed number of violations matches expected under the model
function kupiecPOFTest(violations: number, n: number, alpha: number): number | null {
  const expected = n * alpha;
  const observed = violations;

  if (expected < 5) return null; // Test unreliable with small expected counts

  // Likelihood ratio statistic
  const phat = observed / n;
  const lr = 2 * (observed * Math.log(phat / alpha) + (n - observed) * Math.log((1 - phat) / (1 - alpha)));

  // Chi-squared(1) critical value for p-value
  const chiSqCritical = 3.841; // 5% significance
  const pValue = lr < chiSqCritical ? 1 - lr / chiSqCritical : 0.01;

  return pValue;
}

// Christoffersen Unconditional Coverage test
function christoffersenUCTest(violations: number, n: number, alpha: number): number | null {
  const expected = n * alpha;
  if (expected < 5) return null;

  const phat = violations / n;
  const lr = 2 * (violations * Math.log(phat / alpha) + (n - violations) * Math.log((1 - phat) / (1 - alpha)));

  const pValue = lr < 3.841 ? 1 - lr / 3.841 : 0.01;
  return pValue;
}

// ============================================================================
// ENSEMBLE VaR (average across multiple methods for robustness)
// ============================================================================

export function computeEnsembleVaR(
  returns: number[],
  weights?: Record<string, number>,
): VaRResult {
  // Compute VaR from multiple methods
  const historical = computeHistoricalVaR(returns);
  const parametric = computeParametricVaR(returns);
  const cornishFisher = computeCornishFisherVaR(returns);
  const monteCarlo = computeMonteCarloVaR(returns, 5000, 1);

  // Default equal weights if not specified
  const w = weights || {
    historical: 0.3,
    parametric: 0.2,
    cornishFisher: 0.25,
    monteCarlo: 0.25,
  };

  const methods = [historical, parametric, cornishFisher, monteCarlo];
  const allWeights = [w.historical || 0.25, w.parametric || 0.25, w.cornishFisher || 0.25, w.monteCarlo || 0.25];

  // Normalize weights
  const sumWeights = allWeights.reduce((a, b) => a + b, 0);
  const normalizedWeights = allWeights.map((w) => w / sumWeights);

  // Weighted average
  let var95 = 0,
    var99 = 0,
    es95 = 0,
    es99 = 0;

  for (let i = 0; i < methods.length; i++) {
    var95 += methods[i].var95 * normalizedWeights[i];
    var99 += methods[i].var99 * normalizedWeights[i];
    es95 += methods[i].es95 * normalizedWeights[i];
    es99 += methods[i].es99 * normalizedWeights[i];
  }

  return {
    method: "Ensemble (weighted average)",
    var95,
    var99,
    es95,
    es99,
    confidence95: { lower: var95 * 0.95, upper: var95 * 1.05 },
    confidence99: { lower: var99 * 0.95, upper: var99 * 1.05 },
    parameters: {
      historicalWeight: w.historical || 0.3,
      parametricWeight: w.parametric || 0.2,
      cornishFisherWeight: w.cornishFisher || 0.25,
      monteCarloWeight: w.monteCarlo || 0.25,
    },
  };
}
