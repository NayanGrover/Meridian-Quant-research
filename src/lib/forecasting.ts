import type { CoefficientEstimate, ForecastPoint, ModelCandidate } from "./types";
import { mean, nelderMead, ols, stdDev, studentTCdf } from "./math";

export interface ArmaFit {
  p: number;
  q: number;
  d: number;
  constant: number;
  phi: number[];
  theta: number[];
  sigma2: number;
  residuals: number[];
  fitted: number[];
  logLikelihood: number;
  aic: number;
  bic: number;
  converged: boolean;
  nParams: number;
  nObs: number;
}

function computeResiduals(y: number[], constant: number, phi: number[], theta: number[]): { residuals: number[]; fitted: number[] } {
  const n = y.length;
  const p = phi.length;
  const q = theta.length;
  const residuals = new Array(n).fill(0);
  const fitted = new Array(n).fill(0);
  for (let t = 0; t < n; t++) {
    let val = constant;
    for (let i = 1; i <= p; i++) val += phi[i - 1] * (t - i >= 0 ? y[t - i] : 0);
    for (let j = 1; j <= q; j++) val += theta[j - 1] * (t - j >= 0 ? residuals[t - j] : 0);
    fitted[t] = val;
    residuals[t] = y[t] - val;
  }
  return { residuals, fitted };
}

// Conditional Sum-of-Squares estimation for ARMA(p,q) via Nelder-Mead.
export function fitArmaCss(y: number[], p: number, q: number, d: number): ArmaFit {
  const n = y.length;
  const nParams = 1 + p + q;
  const burnIn = Math.min(n - 5, Math.max(p, q));

  const objective = (params: number[]) => {
    const constant = params[0];
    const phi = params.slice(1, 1 + p);
    const theta = params.slice(1 + p, 1 + p + q);
    const { residuals } = computeResiduals(y, constant, phi, theta);
    let rss = 0;
    for (let t = burnIn; t < n; t++) rss += residuals[t] * residuals[t];
    return rss / (n - burnIn);
  };

  const x0 = new Array(nParams).fill(0);
  x0[0] = mean(y) * (1 - (p > 0 ? 0.5 : 0));
  const result = nelderMead(objective, x0, { maxIterations: 600, tolerance: 1e-10, initialStep: 0.1 });

  const constant = result.x[0];
  const phi = result.x.slice(1, 1 + p);
  const theta = result.x.slice(1 + p, 1 + p + q);
  const { residuals, fitted } = computeResiduals(y, constant, phi, theta);
  const usable = residuals.slice(burnIn);
  const rss = usable.reduce((a, e) => a + e * e, 0);
  const nEff = usable.length;
  const sigma2 = rss / Math.max(1, nEff);
  const logLikelihood = -0.5 * nEff * (Math.log(2 * Math.PI) + Math.log(Math.max(sigma2, 1e-12)) + 1);
  const aic = -2 * logLikelihood + 2 * nParams;
  const bic = -2 * logLikelihood + nParams * Math.log(nEff);
  const converged = result.converged && Number.isFinite(sigma2) && sigma2 > 0 && phi.every((v) => Math.abs(v) < 2) && theta.every((v) => Math.abs(v) < 2);

  return { p, q, d, constant, phi, theta, sigma2, residuals, fitted, logLikelihood, aic, bic, converged, nParams, nObs: nEff };
}

export function diffSeries(x: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < x.length; i++) out.push(x[i] - x[i - 1]);
  return out;
}

export interface AutoArimaResult {
  best: ArmaFit;
  diffLevels: number[][];
  candidates: ModelCandidate[];
}

export function autoArima(logPrices: number[], maxP = 3, maxD = 2, maxQ = 3, timeBudgetMs = 12000): AutoArimaResult {
  const start = Date.now();
  const diffLevels: number[][] = [logPrices];
  for (let d = 1; d <= maxD; d++) diffLevels.push(diffSeries(diffLevels[d - 1]));

  const candidates: ModelCandidate[] = [];
  let best: ArmaFit | null = null;

  for (let d = 0; d <= maxD; d++) {
    const series = diffLevels[d];
    if (series.length < 30) continue;
    for (let p = 0; p <= maxP; p++) {
      for (let q = 0; q <= maxQ; q++) {
        if (p === 0 && q === 0 && d === 0) continue;
        if (Date.now() - start > timeBudgetMs) continue;
        const t0 = Date.now();
        let fit: ArmaFit | null = null;
        try {
          fit = fitArmaCss(series, p, q, d);
        } catch {
          fit = null;
        }
        const runtimeMs = Date.now() - t0;
        candidates.push({
          name: "ARIMA",
          order: `(${p},${d},${q})`,
          aic: fit ? round2(fit.aic) : null,
          bic: fit ? round2(fit.bic) : null,
          logLikelihood: fit ? round2(fit.logLikelihood) : null,
          rmse: null,
          mae: null,
          mape: null,
          runtimeMs,
          converged: fit?.converged ?? false,
          selected: false,
        });
        if (fit && fit.converged) {
          if (!best || fit.bic < best.bic) best = fit;
        }
      }
    }
  }

  if (!best) {
    // Fallback: ARIMA(0,1,0) — a driftless random walk on log-prices.
    best = fitArmaCss(diffLevels[1] ?? diffLevels[0], 0, 0, diffLevels[1] ? 1 : 0);
  }

  candidates.sort((a, b) => (a.bic ?? Infinity) - (b.bic ?? Infinity));
  const chosen = candidates.find((c) => c.order === `(${best!.p},${best!.d},${best!.q})`);
  if (chosen) chosen.selected = true;

  return { best, diffLevels, candidates: candidates.slice(0, 10) };
}

function round2(v: number) {
  return Math.round(v * 100) / 100;
}

export function forecastArma(fit: ArmaFit, steps: number): number[] {
  const { phi, theta, constant, residuals } = fit;
  const p = phi.length;
  const q = theta.length;
  const historyY = [...fit.fitted.map((_, i) => i)]; // placeholder not used
  void historyY;
  const yBuffer: number[] = [];
  const eBuffer: number[] = [...residuals];
  // Reconstruct the tail of the actual series used to fit (approx via fitted+residual).
  const actual = fit.fitted.map((f, i) => f + residuals[i]);
  for (const v of actual) yBuffer.push(v);

  const forecasts: number[] = [];
  for (let h = 0; h < steps; h++) {
    let val = constant;
    for (let i = 1; i <= p; i++) {
      const idx = yBuffer.length - i;
      val += phi[i - 1] * (idx >= 0 ? yBuffer[idx] : 0);
    }
    for (let j = 1; j <= q; j++) {
      const idx = eBuffer.length - j;
      // Future errors have zero expectation; only include known residuals.
      val += j <= h ? 0 : theta[j - 1] * (idx >= 0 ? eBuffer[idx] : 0);
    }
    forecasts.push(val);
    yBuffer.push(val);
    eBuffer.push(0);
  }
  return forecasts;
}

export function integrateForecast(diffLevels: number[][], forecastAtLevel: number[], d: number): number[] {
  let current = forecastAtLevel;
  for (let level = d; level >= 1; level--) {
    const anchor = diffLevels[level - 1][diffLevels[level - 1].length - 1];
    let acc = anchor;
    current = current.map((v) => {
      acc += v;
      return acc;
    });
  }
  return current;
}

export function buildCoefficientEstimates(fit: ArmaFit): CoefficientEstimate[] {
  // Two-stage plug-in regression: regress the modelled series on lagged
  // actuals and the estimated innovation series to obtain interpretable
  // standard errors / significance for the CSS point estimates.
  const y = fit.fitted.map((f, i) => f + fit.residuals[i]);
  const p = fit.phi.length;
  const q = fit.theta.length;
  const burnIn = Math.max(p, q);
  const rows: number[][] = [];
  const target: number[] = [];
  for (let t = burnIn; t < y.length; t++) {
    const row = [1];
    for (let i = 1; i <= p; i++) row.push(y[t - i]);
    for (let j = 1; j <= q; j++) row.push(fit.residuals[t - j]);
    rows.push(row);
    target.push(y[t]);
  }
  if (rows.length < rows[0]?.length + 2) {
    return [{ name: "const", value: fit.constant, stdError: NaN, zValue: NaN, pValue: NaN, significant: false }];
  }
  const reg = ols(rows, target);
  const names = ["const", ...Array.from({ length: p }, (_, i) => `AR.L${i + 1}`), ...Array.from({ length: q }, (_, i) => `MA.L${i + 1}`)];
  return names.map((name, i) => ({
    name,
    value: reg.coefficients[i],
    stdError: reg.stdErrors[i],
    zValue: reg.tValues[i],
    pValue: reg.pValues[i],
    significant: reg.pValues[i] < 0.05,
  }));
}

// ---------------------------------------------------------------------
// Benchmark forecasting models.
// ---------------------------------------------------------------------
export function naiveForecast(series: number[], steps: number): number[] {
  const last = series[series.length - 1];
  return new Array(steps).fill(last);
}

export function driftForecast(series: number[], steps: number): number[] {
  const n = series.length;
  const drift = (series[n - 1] - series[0]) / (n - 1);
  return Array.from({ length: steps }, (_, h) => series[n - 1] + drift * (h + 1));
}

export function meanForecast(series: number[], steps: number): number[] {
  const m = mean(series);
  return new Array(steps).fill(m);
}

export function movingAverageForecast(series: number[], window: number, steps: number): number[] {
  const slice = series.slice(-window);
  const m = mean(slice);
  return new Array(steps).fill(m);
}

// Holt's linear trend exponential smoothing (a pragmatic ETS(A,A,N)).
export function holtLinearForecast(series: number[], steps: number): { forecast: number[]; fitted: number[]; alpha: number; beta: number } {
  const objective = (params: number[]) => {
    const alpha = clamp01(params[0]);
    const beta = clamp01(params[1]);
    let level = series[0];
    let trend = series[1] - series[0];
    let sse = 0;
    for (let t = 1; t < series.length; t++) {
      const forecast = level + trend;
      const err = series[t] - forecast;
      sse += err * err;
      const newLevel = level + trend + alpha * err;
      trend = trend + alpha * beta * err;
      level = newLevel;
    }
    return sse;
  };
  const result = nelderMead(objective, [0.3, 0.1], { maxIterations: 300, initialStep: 0.05 });
  const alpha = clamp01(result.x[0]);
  const beta = clamp01(result.x[1]);

  let level = series[0];
  let trend = series[1] - series[0];
  const fitted: number[] = [series[0]];
  for (let t = 1; t < series.length; t++) {
    const forecast = level + trend;
    fitted.push(forecast);
    const err = series[t] - forecast;
    const newLevel = level + trend + alpha * err;
    trend = trend + alpha * beta * err;
    level = newLevel;
  }
  const forecast = Array.from({ length: steps }, (_, h) => level + trend * (h + 1));
  return { forecast, fitted, alpha, beta };
}

function clamp01(v: number) {
  return Math.max(0.001, Math.min(0.999, v));
}

export function buildForecastPoints(dates: string[], values: number[], lowerWidths: number[], upperWidths: number[]): ForecastPoint[] {
  return dates.map((date, i) => ({
    date,
    value: values[i],
    lower: values[i] - lowerWidths[i],
    upper: values[i] + upperWidths[i],
  }));
}

export function nextBusinessDays(lastDateIso: string, count: number): string[] {
  const dates: string[] = [];
  const cursor = new Date(lastDateIso + "T00:00:00Z");
  while (dates.length < count) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) dates.push(cursor.toISOString().slice(0, 10));
  }
  return dates;
}

export function directionalAccuracy(actual: number[], predicted: number[]): number {
  let correct = 0;
  let total = 0;
  for (let i = 1; i < actual.length; i++) {
    const actualDir = Math.sign(actual[i] - actual[i - 1]);
    const predDir = Math.sign(predicted[i] - predicted[i - 1]);
    if (actualDir === 0 && predDir === 0) continue;
    total++;
    if (actualDir === predDir) correct++;
  }
  return total > 0 ? (correct / total) * 100 : 0;
}

export function zCriticalValue(confidence: number): number {
  // Common two-sided critical values; fall back to a normal approximation.
  if (Math.abs(confidence - 0.95) < 1e-6) return 1.96;
  if (Math.abs(confidence - 0.9) < 1e-6) return 1.645;
  if (Math.abs(confidence - 0.99) < 1e-6) return 2.576;
  return 1.96;
}

export function tTestPValue(t: number, df: number): number {
  return 2 * (1 - studentTCdf(Math.abs(t), df));
}

export function sampleStdDev(x: number[]): number {
  return stdDev(x);
}
