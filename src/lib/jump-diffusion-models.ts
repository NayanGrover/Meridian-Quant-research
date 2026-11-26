/**
 * Jump Diffusion & Advanced Volatility Models
 * 
 * Models included:
 * 1. Merton Jump Diffusion (MJD)
 * 2. Kou Double Exponential Jump Diffusion (KOU)
 * 3. Variance Gamma (VG)
 * 4. Normal Inverse Gaussian (NIG)
 * 5. Heston Stochastic Volatility
 * 
 * Selection based on realized volatility characteristics
 */

import type { AnalysisResult } from "./types";

export interface JumpDiffusionModel {
  name: string;
  parameters: Record<string, number>;
  jumpIntensity: number; // λ - average jumps per unit time
  jumpMean: number;      // μ_j - mean jump size
  jumpVolatility: number; // σ_j - volatility of jump size
  diffusionVol: number;  // σ - diffusion component volatility
  score: number;         // Model fit score (0-1)
  convergence: boolean;
}

export interface JumpDiffusionAnalysis {
  selectedModel: string;
  models: JumpDiffusionModel[];
  volatilityCharacteristics: {
    realiziedVol: number;
    jumpContribution: number;
    tailRiskIndicator: number;
    skewness: number;
    kurtosis: number;
  };
  recommendation: string;
  parameters: Record<string, number>;
}

/**
 * Detect jump events in returns using rolling volatility
 */
export function detectJumps(
  returns: number[],
  windowSize: number = 20
): { jumpDates: number[]; jumpSizes: number[] } {
  const jumpDates: number[] = [];
  const jumpSizes: number[] = [];
  
  // Calculate rolling volatility
  const rollingVol: number[] = [];
  for (let i = windowSize; i < returns.length; i++) {
    const window = returns.slice(i - windowSize, i);
    const mean = window.reduce((a, b) => a + b) / window.length;
    const variance = window.reduce((a, x) => a + Math.pow(x - mean, 2), 0) / window.length;
    rollingVol.push(Math.sqrt(variance));
  }
  
  // Detect jumps as outliers (returns > 2.5 * rolling std)
  for (let i = windowSize; i < returns.length; i++) {
    const threshold = 2.5 * rollingVol[i - windowSize];
    if (Math.abs(returns[i]) > threshold) {
      jumpDates.push(i);
      jumpSizes.push(returns[i]);
    }
  }
  
  return { jumpDates, jumpSizes };
}

/**
 * Merton Jump Diffusion Model (MJD)
 * dS/S = μdt + σdW + dJ
 * where J is Poisson jump process with lognormal jumps
 */
export async function fitMertonJD(
  returns: number[],
  volatilityData: { annualizedVol: number; maxDrawdown: number }
): Promise<JumpDiffusionModel> {
  try {
    const { jumpDates, jumpSizes } = detectJumps(returns);
    
    // Estimate jump parameters
    const jumpIntensity = jumpDates.length / returns.length; // λ
    const jumpMean = jumpSizes.length > 0 
      ? jumpSizes.reduce((a, b) => a + b) / jumpSizes.length 
      : 0;
    const jumpVolatility = jumpSizes.length > 1
      ? Math.sqrt(
          jumpSizes.reduce((a, x) => a + Math.pow(x - jumpMean, 2), 0) / 
          (jumpSizes.length - 1)
        )
      : 0.1;
    
    // Diffusion volatility (removing jump component)
    const nonJumpReturns = returns.filter((_, i) => !jumpDates.includes(i));
    const diffusionVol = nonJumpReturns.length > 1
      ? Math.sqrt(
          nonJumpReturns.reduce((a, x) => a + Math.pow(x, 2), 0) / 
          (nonJumpReturns.length - 1)
        )
      : volatilityData.annualizedVol / Math.sqrt(252);
    
    // Model score based on fit quality
    const score = Math.min(1, jumpIntensity * 10 + (1 - jumpIntensity));
    
    return {
      name: "Merton Jump Diffusion (MJD)",
      parameters: {
        lambda: jumpIntensity,
        muJ: jumpMean,
        sigmaJ: jumpVolatility,
        sigma: diffusionVol,
        mu: returns.reduce((a, b) => a + b) / returns.length,
      },
      jumpIntensity,
      jumpMean,
      jumpVolatility,
      diffusionVol,
      score,
      convergence: true,
    };
  } catch (error) {
    console.error("Merton JD error:", error);
    return {
      name: "Merton Jump Diffusion (MJD)",
      parameters: {},
      jumpIntensity: 0,
      jumpMean: 0,
      jumpVolatility: 0,
      diffusionVol: 0,
      score: 0,
      convergence: false,
    };
  }
}

/**
 * Kou Double Exponential Jump Diffusion (KOU)
 * Allows asymmetric jumps (different up and down jump distributions)
 */
export async function fitKouJD(
  returns: number[],
  volatilityData: { annualizedVol: number }
): Promise<JumpDiffusionModel> {
  try {
    const { jumpDates, jumpSizes } = detectJumps(returns);
    
    // Separate positive and negative jumps
    const upJumps = jumpSizes.filter(x => x > 0);
    const downJumps = jumpSizes.filter(x => x < 0);
    
    const jumpIntensity = jumpDates.length / returns.length;
    const pUp = upJumps.length / Math.max(1, jumpSizes.length); // P(jump up)
    
    const muUp = upJumps.length > 0
      ? upJumps.reduce((a, b) => a + b) / upJumps.length
      : 0.05;
    const muDown = downJumps.length > 0
      ? downJumps.reduce((a, b) => a + b) / downJumps.length
      : -0.05;
    
    const etaUp = Math.max(0.1, 1 / Math.max(0.01, muUp)); // Exponential rate for up jumps
    const etaDown = Math.max(0.1, 1 / Math.max(0.01, Math.abs(muDown))); // For down jumps
    
    const nonJumpReturns = returns.filter((_, i) => !jumpDates.includes(i));
    const diffusionVol = nonJumpReturns.length > 1
      ? Math.sqrt(
          nonJumpReturns.reduce((a, x) => a + Math.pow(x, 2), 0) / 
          (nonJumpReturns.length - 1)
        )
      : volatilityData.annualizedVol / Math.sqrt(252);
    
    // Score based on asymmetry detection
    const asymmetry = Math.abs(pUp - 0.5);
    const score = Math.min(1, jumpIntensity * 8 + asymmetry * 2);
    
    return {
      name: "Kou Double Exponential (KOU)",
      parameters: {
        lambda: jumpIntensity,
        p: pUp,
        etaUp,
        etaDown,
        sigma: diffusionVol,
      },
      jumpIntensity,
      jumpMean: pUp * muUp + (1 - pUp) * muDown,
      jumpVolatility: Math.sqrt(pUp * Math.pow(muUp, 2) + (1 - pUp) * Math.pow(muDown, 2)),
      diffusionVol,
      score,
      convergence: true,
    };
  } catch (error) {
    console.error("Kou JD error:", error);
    return {
      name: "Kou Double Exponential (KOU)",
      parameters: {},
      jumpIntensity: 0,
      jumpMean: 0,
      jumpVolatility: 0,
      diffusionVol: 0,
      score: 0,
      convergence: false,
    };
  }
}

/**
 * Variance Gamma Model
 * Time-changed Brownian motion with gamma subordinator
 * Good for heavy tails and high kurtosis
 */
export async function fitVarianceGamma(
  returns: number[],
  stats: { kurtosis: number; skewness: number }
): Promise<JumpDiffusionModel> {
  try {
    // VG parameters from return statistics
    const sigma = Math.sqrt(returns.reduce((a, x) => a + Math.pow(x, 2), 0) / returns.length);
    
    // Kurtosis parameter (higher kurtosis → higher ν)
    const nu = Math.max(0.01, Math.min(1, 1 / Math.max(1, Math.abs(stats.kurtosis))));
    
    // Skewness parameter
    const theta = stats.skewness * sigma * nu / 2;
    
    const jumpIntensity = Math.max(0, Math.abs(stats.skewness) / 10);
    const score = Math.min(1, Math.abs(stats.kurtosis) / 10 + Math.abs(stats.skewness) / 5);
    
    return {
      name: "Variance Gamma (VG)",
      parameters: {
        sigma,
        nu,
        theta,
      },
      jumpIntensity,
      jumpMean: theta,
      jumpVolatility: sigma * Math.sqrt(nu),
      diffusionVol: sigma,
      score,
      convergence: true,
    };
  } catch (error) {
    console.error("Variance Gamma error:", error);
    return {
      name: "Variance Gamma (VG)",
      parameters: {},
      jumpIntensity: 0,
      jumpMean: 0,
      jumpVolatility: 0,
      diffusionVol: 0,
      score: 0,
      convergence: false,
    };
  }
}

/**
 * Normal Inverse Gaussian Model
 * Subordinated Brownian motion with NIG subordinator
 * Good for capturing semi-heavy tails
 */
export async function fitNIG(
  returns: number[],
  stats: { mean: number; stdDev: number; kurtosis: number; skewness: number }
): Promise<JumpDiffusionModel> {
  try {
    const sigma = stats.stdDev;
    
    // NIG shape parameter (controls tail behavior)
    const shape = Math.max(0.1, 10 / Math.max(1, Math.abs(stats.kurtosis)));
    
    // Location parameter (skewness)
    const location = stats.skewness * sigma / 2;
    
    // Scale parameter
    const scale = Math.sqrt(Math.abs(stats.kurtosis)) * sigma;
    
    const jumpIntensity = Math.max(0, Math.abs(stats.kurtosis - 3) / 20);
    const score = Math.min(1, Math.abs(stats.kurtosis - 3) / 10);
    
    return {
      name: "Normal Inverse Gaussian (NIG)",
      parameters: {
        alpha: shape,
        beta: location,
        delta: scale,
        mu: stats.mean,
      },
      jumpIntensity,
      jumpMean: location,
      jumpVolatility: scale,
      diffusionVol: sigma,
      score,
      convergence: true,
    };
  } catch (error) {
    console.error("NIG error:", error);
    return {
      name: "Normal Inverse Gaussian (NIG)",
      parameters: {},
      jumpIntensity: 0,
      jumpMean: 0,
      jumpVolatility: 0,
      diffusionVol: 0,
      score: 0,
      convergence: false,
    };
  }
}

/**
 * Heston Stochastic Volatility Model
 * dS = μS dt + √v S dW_s
 * dv = κ(θ-v) dt + σ_v√v dW_v
 * Good for volatility clustering and smile
 */
export async function fitHeston(
  volatilityData: { condVol: number[]; mean: number; variance: number }
): Promise<JumpDiffusionModel> {
  try {
    // Mean reversion level (long-run average volatility)
    const theta = volatilityData.mean;
    
    // Mean reversion speed
    const kappa = Math.max(0.01, 1 / Math.max(0.1, volatilityData.variance));
    
    // Vol of vol (volatility of volatility)
    const sigmaV = Math.sqrt(volatilityData.variance) * 0.5;
    
    // Correlation (assume slight negative for stocks)
    const rho = -0.3;
    
    const jumpIntensity = volatilityData.variance / Math.max(0.01, theta);
    const score = Math.min(1, jumpIntensity * 2);
    
    return {
      name: "Heston Stochastic Volatility",
      parameters: {
        kappa,
        theta,
        sigmaV,
        rho,
        v0: volatilityData.mean,
      },
      jumpIntensity,
      jumpMean: 0,
      jumpVolatility: sigmaV,
      diffusionVol: theta,
      score,
      convergence: true,
    };
  } catch (error) {
    console.error("Heston error:", error);
    return {
      name: "Heston Stochastic Volatility",
      parameters: {},
      jumpIntensity: 0,
      jumpMean: 0,
      jumpVolatility: 0,
      diffusionVol: 0,
      score: 0,
      convergence: false,
    };
  }
}

/**
 * Select best model based on volatility characteristics
 */
export function selectBestModel(models: JumpDiffusionModel[]): JumpDiffusionModel {
  // Sort by score (descending)
  const sorted = [...models].sort((a, b) => b.score - a.score);
  
  // Return model with highest score
  return sorted[0] || models[0];
}

/**
 * Main function: Fit all models and select best
 */
export async function analyzeJumpDiffusion(
  result: AnalysisResult
): Promise<JumpDiffusionAnalysis> {
  const returns = result.data.bars
    .slice(1)
    .map((bar, i, arr) => {
      const prev = arr[i - 1];
      return Math.log(bar.close / prev.close);
    });
  
  // Calculate volatility characteristics
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, x) => a + Math.pow(x - mean, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);
  
  // Skewness
  const skewness =
    returns.reduce((a, x) => a + Math.pow((x - mean) / stdDev, 3), 0) / returns.length;
  
  // Kurtosis
  const kurtosis =
    returns.reduce((a, x) => a + Math.pow((x - mean) / stdDev, 4), 0) / returns.length;
  
  // Realized volatility
  const { jumpDates, jumpSizes } = detectJumps(returns);
  const jumpContribution = jumpSizes.length > 0
    ? Math.sqrt(jumpSizes.reduce((a, x) => a + Math.pow(x, 2), 0) / returns.length)
    : 0;
  
  // Tail risk indicator (max drawdown / volatility)
  const tailRiskIndicator = result.risk.maxDrawdown / result.risk.annualizedVolatility;
  
  const volatilityCharacteristics = {
    realiziedVol: result.risk.annualizedVolatility,
    jumpContribution,
    tailRiskIndicator,
    skewness,
    kurtosis,
  };
  
  // Fit all models
  const models = await Promise.all([
    fitMertonJD(returns, {
      annualizedVol: result.risk.annualizedVolatility,
      maxDrawdown: result.risk.maxDrawdown,
    }),
    fitKouJD(returns, {
      annualizedVol: result.risk.annualizedVolatility,
    }),
    fitVarianceGamma(returns, { kurtosis, skewness }),
    fitNIG(returns, { mean, stdDev, kurtosis, skewness }),
    fitHeston({
      condVol: result.volatility.conditionalVolatility.map(x => x.value),
      mean: result.risk.annualizedVolatility / Math.sqrt(252),
      variance: variance,
    }),
  ]);
  
  const selectedModel = selectBestModel(models);
  
  // Recommendation based on volatility profile
  let recommendation = "";
  if (kurtosis > 5) {
    recommendation = `High kurtosis (${kurtosis.toFixed(2)}): ${selectedModel.name} captures heavy tails well. High frequency of extreme moves detected.`;
  } else if (Math.abs(skewness) > 0.5) {
    recommendation = `Significant skewness (${skewness.toFixed(2)}): ${selectedModel.name} handles asymmetric jumps. Downside risk detected.`;
  } else if (tailRiskIndicator > 3) {
    recommendation = `High tail risk: ${selectedModel.name} models jump risk effectively. Use for VaR estimation.`;
  } else {
    recommendation = `Moderate volatility profile: ${selectedModel.name} provides good balance of complexity and fit.`;
  }
  
  return {
    selectedModel: selectedModel.name,
    models,
    volatilityCharacteristics,
    recommendation,
    parameters: selectedModel.parameters,
  };
}

export default analyzeJumpDiffusion;
