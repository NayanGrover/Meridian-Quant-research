import type { AcfPacfPoint, CorrelationDiagnostics, HypothesisTestResult, StationarityAnalysis, StationarityPhaseResult } from "./types";
import { chiSquareCdf, diff, mean, ols, variance } from "./math";

// ---------------------------------------------------------------------
// Augmented Dickey-Fuller test (regression with constant, no trend) using
// an asymptotic MacKinnon-style response-surface approximation for the
// p-value. This mirrors the standard "c" (constant only) specification
// most appropriate for asset price / return series.
// ---------------------------------------------------------------------
const ADF_TAU_TABLE: [number, number][] = [
  [0.01, -3.43],
  [0.025, -3.12],
  [0.05, -2.86],
  [0.10, -2.57],
  [0.25, -2.2],
  [0.5, -1.61],
  [0.75, -0.95],
  [0.90, -0.44],
  [0.95, -0.07],
  [0.975, 0.23],
  [0.99, 0.6],
];

function interpolatePValue(stat: number, table: [number, number][]): number {
  // table rows are [cumulativeProbability, criticalValue], sorted by criticalValue ascending.
  const sorted = [...table].sort((a, b) => a[1] - b[1]);
  if (stat <= sorted[0][1]) return sorted[0][0];
  if (stat >= sorted[sorted.length - 1][1]) return sorted[sorted.length - 1][0];
  for (let i = 0; i < sorted.length - 1; i++) {
    const [p0, v0] = sorted[i];
    const [p1, v1] = sorted[i + 1];
    if (stat >= v0 && stat <= v1) {
      const frac = (stat - v0) / (v1 - v0);
      return p0 + frac * (p1 - p0);
    }
  }
  return 0.5;
}

export function adfTest(series: number[], alpha = 0.05): HypothesisTestResult {
  const n = series.length;
  const maxLag = Math.max(1, Math.min(12, Math.floor(12 * Math.pow(n / 100, 0.25))));
  const y = series;
  const dy = diff(y, 1);

  // Build regression: dy_t = c + rho*y_{t-1} + sum(gamma_i * dy_{t-i}) + e_t
  const lag = Math.min(maxLag, Math.max(0, dy.length - 10));
  const rows: number[][] = [];
  const target: number[] = [];
  for (let t = lag; t < dy.length; t++) {
    const row = [1, y[t]]; // intercept, y_{t-1} (index t in y corresponds to dy_t = y[t+1]-y[t])
    for (let i = 1; i <= lag; i++) row.push(dy[t - i]);
    rows.push(row);
    target.push(dy[t]);
  }
  if (rows.length < 10) {
    return failedTest("Augmented Dickey-Fuller Test", "Insufficient observations to run the test reliably.");
  }
  const fit = ols(rows, target);
  const rhoIdx = 1;
  const tStat = fit.tValues[rhoIdx];
  const pValue = interpolatePValue(tStat, ADF_TAU_TABLE);
  const reject = pValue < alpha;

  return {
    name: "Augmented Dickey-Fuller Test",
    statistic: tStat,
    pValue,
    nullHypothesis: "The series has a unit root (it is non-stationary).",
    altHypothesis: "The series is stationary (does not have a unit root).",
    decision: reject ? "Reject the null hypothesis" : "Fail to reject the null hypothesis",
    rejectNull: reject,
    significanceLevel: alpha,
    explanation: "Tests whether a time series' statistical properties (mean, variance) change over time by checking for a unit root.",
    interpretation: reject
      ? "The series appears stationary — its statistical properties are stable over time, which is required for classical time-series models."
      : "The series appears non-stationary — its mean/variance drift over time. A transformation (differencing / log-returns) is required before mean-model fitting.",
    criticalValues: { "1%": -3.43, "5%": -2.86, "10%": -2.57 },
    extra: { lagsUsed: lag, observations: rows.length },
  };
}

const KPSS_TABLE: [number, number][] = [
  [0.10, 0.347],
  [0.05, 0.463],
  [0.025, 0.574],
  [0.01, 0.739],
];

export function kpssTest(series: number[], alpha = 0.05): HypothesisTestResult {
  const n = series.length;
  const m = mean(series);
  const residuals = series.map((v) => v - m);
  const cumRes: number[] = [];
  let acc = 0;
  for (const r of residuals) {
    acc += r;
    cumRes.push(acc);
  }
  const s2 = cumRes.reduce((a, v) => a + v * v, 0);
  const bandwidth = Math.max(1, Math.floor(4 * Math.pow(n / 100, 0.25)));
  let lrv = residuals.reduce((a, v) => a + v * v, 0) / n;
  for (let l = 1; l <= bandwidth; l++) {
    let cov = 0;
    for (let t = l; t < n; t++) cov += residuals[t] * residuals[t - l];
    cov /= n;
    const weight = 1 - l / (bandwidth + 1);
    lrv += 2 * weight * cov;
  }
  const stat = s2 / (n * n * lrv);

  // KPSS p-value: interpolate using table [prob-of-exceedance, criticalValue].
  const sorted = [...KPSS_TABLE].sort((a, b) => a[1] - b[1]);
  let pValue: number;
  if (stat <= sorted[0][1]) pValue = 0.10;
  else if (stat >= sorted[sorted.length - 1][1]) pValue = 0.01;
  else {
    let p = 0.1;
    for (let i = 0; i < sorted.length - 1; i++) {
      const [p0, v0] = sorted[i];
      const [p1, v1] = sorted[i + 1];
      if (stat >= v0 && stat <= v1) {
        const frac = (stat - v0) / (v1 - v0);
        p = p0 + frac * (p1 - p0);
      }
    }
    pValue = p;
  }
  const reject = pValue < alpha;

  return {
    name: "KPSS Test",
    statistic: stat,
    pValue,
    nullHypothesis: "The series is (level) stationary.",
    altHypothesis: "The series has a unit root (it is non-stationary).",
    decision: reject ? "Reject the null hypothesis" : "Fail to reject the null hypothesis",
    rejectNull: reject,
    significanceLevel: alpha,
    explanation: "Tests stationarity directly (opposite null hypothesis to ADF), providing a useful cross-check.",
    interpretation: reject
      ? "KPSS rejects stationarity, corroborating evidence of a unit root or trending behaviour."
      : "KPSS does not reject stationarity, consistent with a mean-reverting series.",
    criticalValues: { "1%": 0.739, "5%": 0.463, "10%": 0.347 },
  };
}

function failedTest(name: string, reason: string): HypothesisTestResult {
  return {
    name,
    statistic: NaN,
    pValue: null,
    nullHypothesis: "N/A",
    altHypothesis: "N/A",
    decision: "Could not be computed",
    rejectNull: false,
    significanceLevel: 0.05,
    explanation: reason,
    interpretation: reason,
  };
}

export function computeStationarityAnalysis(prices: number[], returns: number[]): StationarityAnalysis {
  const phases: StationarityPhaseResult[] = [];

  const logPrices = prices.every((p) => p > 0) ? prices.map((p) => Math.log(p)) : null;

  const priceAdf = adfTest(prices);
  const priceKpss = kpssTest(prices);
  phases.push({ series: "price", adf: priceAdf, kpss: priceKpss, isStationary: priceAdf.rejectNull && !priceKpss.rejectNull });

  if (logPrices) {
    const logAdf = adfTest(logPrices);
    const logKpss = kpssTest(logPrices);
    phases.push({ series: "log_price", adf: logAdf, kpss: logKpss, isStationary: logAdf.rejectNull && !logKpss.rejectNull });
  }

  const returnAdf = adfTest(returns);
  const returnKpss = kpssTest(returns);
  const returnsStationary = returnAdf.rejectNull && !returnKpss.rejectNull;
  phases.push({ series: "returns", adf: returnAdf, kpss: returnKpss, isStationary: returnsStationary });

  let finalSeriesUsed: StationarityAnalysis["finalSeriesUsed"] = "returns";
  let transformationApplied = "Natural log followed by first differencing (log returns).";

  if (!returnsStationary) {
    const diff2 = diff(returns, 1);
    if (diff2.length > 30) {
      const d2Adf = adfTest(diff2);
      const d2Kpss = kpssTest(diff2);
      const d2Stationary = d2Adf.rejectNull && !d2Kpss.rejectNull;
      phases.push({ series: "diff2", adf: d2Adf, kpss: d2Kpss, isStationary: d2Stationary });
      if (d2Stationary) {
        finalSeriesUsed = "diff2";
        transformationApplied = "Log returns were still non-stationary; a second difference was applied (used only because statistically justified).";
      }
    }
  }

  const interpretation = returnsStationary
    ? "Log returns are stationary and are used directly as the modelling series for the mean and volatility models."
    : `Log returns showed residual non-stationarity; the pipeline automatically escalated to the next valid transformation (${finalSeriesUsed}).`;

  return { phases, transformationApplied, finalSeriesUsed, interpretation };
}

// ---------------------------------------------------------------------
// ACF / PACF and Ljung-Box / ARCH-LM diagnostics.
// ---------------------------------------------------------------------
export function autocorrelation(x: number[], maxLag: number): number[] {
  const n = x.length;
  const m = mean(x);
  const denom = x.reduce((a, v) => a + (v - m) ** 2, 0);
  const out: number[] = [];
  for (let lag = 0; lag <= maxLag; lag++) {
    let num = 0;
    for (let t = lag; t < n; t++) num += (x[t] - m) * (x[t - lag] - m);
    out.push(denom !== 0 ? num / denom : 0);
  }
  return out;
}

export function partialAutocorrelation(x: number[], maxLag: number): number[] {
  const acf = autocorrelation(x, maxLag);
  const phi: number[][] = [[]];
  const pacf: number[] = [1];
  for (let k = 1; k <= maxLag; k++) {
    const prev = phi[k - 1];
    if (k === 1) {
      const p = acf[1];
      phi[1] = [p];
      pacf.push(p);
      continue;
    }
    let num = acf[k];
    for (let j = 1; j < k; j++) num -= prev[j - 1] * acf[k - j];
    let denom = 1;
    for (let j = 1; j < k; j++) denom -= prev[j - 1] * acf[j];
    const phiKK = denom !== 0 ? num / denom : 0;
    const current = new Array(k).fill(0);
    for (let j = 0; j < k - 1; j++) current[j] = prev[j] - phiKK * prev[k - 2 - j];
    current[k - 1] = phiKK;
    phi[k] = current;
    pacf.push(phiKK);
  }
  return pacf;
}

export function buildAcfPacfPoints(values: number[], maxLag: number, confBand: number): AcfPacfPoint[] {
  return values.slice(1).map((v, i) => ({ lag: i + 1, value: v, significant: Math.abs(v) > confBand }));
}

export function ljungBoxTest(residuals: number[], lags: number, fittedParams = 0, alpha = 0.05): HypothesisTestResult {
  const n = residuals.length;
  const acf = autocorrelation(residuals, lags);
  let stat = 0;
  for (let k = 1; k <= lags; k++) {
    stat += (acf[k] * acf[k]) / (n - k);
  }
  stat *= n * (n + 2);
  const df = Math.max(1, lags - fittedParams);
  const pValue = 1 - chiSquareCdf(stat, df);
  const reject = pValue < alpha;
  return {
    name: "Ljung-Box Test",
    statistic: stat,
    pValue,
    nullHypothesis: "The residuals are independently distributed (no autocorrelation up to the tested lag).",
    altHypothesis: "The residuals exhibit autocorrelation (serial dependence).",
    decision: reject ? "Reject the null hypothesis" : "Fail to reject the null hypothesis",
    rejectNull: reject,
    significanceLevel: alpha,
    explanation: "Jointly tests whether several autocorrelation coefficients are simultaneously different from zero.",
    interpretation: reject
      ? "Significant autocorrelation remains — the mean model has not fully captured the linear dependence structure."
      : "No significant remaining autocorrelation — residuals behave approximately like white noise.",
    extra: { lags, degreesOfFreedom: df },
  };
}

export function archLmTest(residuals: number[], lags = 5, alpha = 0.05): HypothesisTestResult {
  const sq = residuals.map((r) => r * r);
  const n = sq.length;
  if (n - lags < lags + 5) {
    return failedTest("ARCH-LM Test", "Insufficient observations for the requested lag order.");
  }
  const rows: number[][] = [];
  const target: number[] = [];
  for (let t = lags; t < n; t++) {
    const row = [1];
    for (let i = 1; i <= lags; i++) row.push(sq[t - i]);
    rows.push(row);
    target.push(sq[t]);
  }
  const fit = ols(rows, target);
  const stat = rows.length * fit.rSquared;
  const pValue = 1 - chiSquareCdf(stat, lags);
  const reject = pValue < alpha;
  return {
    name: "ARCH-LM Test",
    statistic: stat,
    pValue,
    nullHypothesis: "No ARCH effects are present (residual variance is constant / homoscedastic).",
    altHypothesis: "ARCH effects are present (volatility clustering / conditional heteroscedasticity).",
    decision: reject ? "Reject the null hypothesis" : "Fail to reject the null hypothesis",
    rejectNull: reject,
    significanceLevel: alpha,
    explanation: "Tests whether squared residuals are autocorrelated, which signals time-varying volatility.",
    interpretation: reject
      ? "Volatility clustering is present — a GARCH-family model is appropriate for modelling conditional variance."
      : "No significant ARCH effects — a simple historical-volatility estimate is likely sufficient.",
    extra: { lags },
  };
}

export function computeCorrelationDiagnostics(returns: number[]): CorrelationDiagnostics {
  const maxLag = Math.min(40, Math.floor(returns.length / 4));
  const acfVals = autocorrelation(returns, maxLag);
  const pacfVals = partialAutocorrelation(returns, maxLag);
  const confBand = 1.96 / Math.sqrt(returns.length);
  const acfPoints = buildAcfPacfPoints(acfVals, maxLag, confBand);
  const pacfPoints = buildAcfPacfPoints(pacfVals, maxLag, confBand);
  const ljungBoxRaw = ljungBoxTest(returns, Math.min(10, maxLag));

  const suggestedAr = pacfPoints.findIndex((p) => !p.significant);
  const suggestedMa = acfPoints.findIndex((p) => !p.significant);

  const interpretation = ljungBoxRaw.rejectNull
    ? "Returns show statistically significant serial correlation — an ARIMA-family mean model can potentially extract predictable structure."
    : "Returns closely resemble white noise. Any short-term linear dependence is weak, so mean-model forecasts should be treated with appropriately wide uncertainty.";

  return {
    acf: acfPoints,
    pacf: pacfPoints,
    confidenceBand: confBand,
    ljungBoxRaw,
    suggestedAr: suggestedAr < 0 ? 1 : Math.max(0, suggestedAr),
    suggestedMa: suggestedMa < 0 ? 1 : Math.max(0, suggestedMa),
    interpretation,
  };
}
