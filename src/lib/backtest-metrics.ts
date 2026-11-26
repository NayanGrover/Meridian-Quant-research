import type { BacktestMetrics } from "./types";
import { mean } from "./math";

export function mae(actual: number[], predicted: number[]): number {
  return mean(actual.map((a, i) => Math.abs(a - predicted[i])));
}

export function rmse(actual: number[], predicted: number[]): number {
  return Math.sqrt(mean(actual.map((a, i) => (a - predicted[i]) ** 2)));
}

export function mape(actual: number[], predicted: number[]): number {
  return mean(actual.map((a, i) => (a !== 0 ? Math.abs((a - predicted[i]) / a) : 0))) * 100;
}

export function smape(actual: number[], predicted: number[]): number {
  return (
    mean(
      actual.map((a, i) => {
        const denom = (Math.abs(a) + Math.abs(predicted[i])) / 2;
        return denom !== 0 ? Math.abs(a - predicted[i]) / denom : 0;
      })
    ) * 100
  );
}

export function mase(actual: number[], predicted: number[], trainSeries: number[]): number | null {
  if (trainSeries.length < 2) return null;
  const naiveErrors: number[] = [];
  for (let i = 1; i < trainSeries.length; i++) naiveErrors.push(Math.abs(trainSeries[i] - trainSeries[i - 1]));
  const scale = mean(naiveErrors);
  if (!scale || scale === 0) return null;
  return mae(actual, predicted) / scale;
}

export function medianAbsoluteError(actual: number[], predicted: number[]): number {
  const errs = actual.map((a, i) => Math.abs(a - predicted[i])).sort((a, b) => a - b);
  const n = errs.length;
  if (n === 0) return NaN;
  return n % 2 === 0 ? (errs[n / 2 - 1] + errs[n / 2]) / 2 : errs[(n - 1) / 2];
}

export function meanForecastError(actual: number[], predicted: number[]): number {
  return mean(actual.map((a, i) => a - predicted[i]));
}

export function theilsU(actual: number[], predicted: number[]): number | null {
  const n = actual.length;
  if (n < 2) return null;
  let numer = 0;
  let denom = 0;
  for (let i = 1; i < n; i++) {
    numer += ((predicted[i] - actual[i]) / actual[i - 1]) ** 2;
    denom += ((actual[i] - actual[i - 1]) / actual[i - 1]) ** 2;
  }
  return denom > 0 ? Math.sqrt(numer / denom) : null;
}

export function directionalAccuracyPct(actual: number[], predicted: number[]): number {
  let correct = 0;
  let total = 0;
  for (let i = 1; i < actual.length; i++) {
    const actualDir = Math.sign(actual[i] - actual[i - 1]);
    const predDir = Math.sign(predicted[i] - actual[i - 1]);
    if (actualDir === 0) continue;
    total++;
    if (actualDir === predDir) correct++;
  }
  return total > 0 ? (correct / total) * 100 : 0;
}

export function coveragePct(actual: number[], lower: number[], upper: number[]): number {
  let inside = 0;
  for (let i = 0; i < actual.length; i++) if (actual[i] >= lower[i] && actual[i] <= upper[i]) inside++;
  return actual.length > 0 ? (inside / actual.length) * 100 : 0;
}

export function computeAllMetrics(
  actual: number[],
  predicted: number[],
  lower: number[],
  upper: number[],
  trainSeries: number[],
  runtimeMs: number
): BacktestMetrics {
  return {
    mae: mae(actual, predicted),
    rmse: rmse(actual, predicted),
    mape: mape(actual, predicted),
    smape: smape(actual, predicted),
    mase: mase(actual, predicted, trainSeries),
    medianAbsoluteError: medianAbsoluteError(actual, predicted),
    meanForecastError: meanForecastError(actual, predicted),
    theilsU: theilsU(actual, predicted),
    directionalAccuracy: directionalAccuracyPct(actual, predicted),
    hitRatio: directionalAccuracyPct(actual, predicted),
    coverage95: coveragePct(actual, lower, upper),
    runtimeMs,
  };
}
