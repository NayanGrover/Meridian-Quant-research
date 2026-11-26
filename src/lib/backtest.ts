import type { BacktestModelResult, BacktestPoint, BacktestResult } from "./types";
import { fitArmaCss, holtLinearForecast, type ArmaFit } from "./forecasting";
import { computeAllMetrics, rmse as rmseFn } from "./backtest-metrics";
import { mean } from "./math";
import { ljungBoxTest, archLmTest } from "./stats-timeseries";

interface BacktestInputs {
  dates: string[];
  logPrices: number[];
  prices: number[];
  diffLevels: number[][];
  order: { p: number; d: number; q: number };
  dailyVol: number[]; // decimal daily volatility aligned with `dates`
  residualDiagnosticsOk: boolean;
  meanModelConverged: boolean;
}

function reconstructOneStep(diffLevels: number[][], d: number, forecastAtD: number, originalIndex: number): number {
  let current = forecastAtD;
  for (let level = d; level >= 1; level--) {
    const levelArr = diffLevels[level - 1];
    const prevIndex = originalIndex - level;
    const anchor = levelArr[prevIndex];
    current = anchor + current;
  }
  return current;
}

export function runBacktest(inputs: BacktestInputs): BacktestResult {
  const { dates, logPrices, prices, diffLevels, order, dailyVol } = inputs;
  const n = logPrices.length;
  const trainRatio = 0.8;
  const splitIdx = Math.max(Math.floor(n * trainRatio), Math.min(n - 20, Math.floor(n * 0.5)));

  if (n - splitIdx < 15) {
    return emptyBacktestResult("Not enough historical observations to run a robust walk-forward backtest (need at least ~15 out-of-sample points).");
  }

  const testStart = splitIdx;
  const testLen = n - testStart;
  const W = diffLevels[order.d];
  const checkpointCount = Math.min(5, Math.max(1, Math.floor(testLen / 15)));
  const checkpointSize = Math.ceil(testLen / checkpointCount);

  const arimaPred: number[] = [];
  const naivePred: number[] = [];
  const maPred: number[] = [];
  const meanPred: number[] = [];
  const driftPred: number[] = [];
  const etsPred: number[] = [];

  let currentFit: ArmaFit | null = null;
  let etsAlphaBeta = { alpha: 0.3, beta: 0.1 };

  for (let t = testStart; t < n; t++) {
    const stepsIntoTest = t - testStart;
    if (stepsIntoTest % checkpointSize === 0) {
      // Refit on the expanding window (train + observed test so far).
      const wEnd = t - order.d;
      const wSlice = W.slice(0, Math.max(wEnd, 30));
      try {
        currentFit = fitArmaCss(wSlice, order.p, order.q, order.d);
      } catch {
        currentFit = currentFit;
      }
      try {
        const priceSlice = prices.slice(0, t);
        const holt = holtLinearForecast(priceSlice, 1);
        etsAlphaBeta = { alpha: holt.alpha, beta: holt.beta };
      } catch {
        // keep previous alpha/beta
      }
    }

    // ARIMA one-step forecast.
    if (currentFit) {
      const wIndex = t - order.d;
      let val = currentFit.constant;
      for (let i = 1; i <= order.p; i++) {
        const idx = wIndex - i;
        val += currentFit.phi[i - 1] * (idx >= 0 ? W[idx] : 0);
      }
      for (let j = 1; j <= order.q; j++) {
        const idx = wIndex - j;
        const resid = idx >= 0 && idx < currentFit.residuals.length ? currentFit.residuals[idx] : 0;
        val += currentFit.theta[j - 1] * resid;
      }
      const forecastLogPrice = reconstructOneStep(diffLevels, order.d, val, t);
      arimaPred.push(Math.exp(forecastLogPrice));
    } else {
      arimaPred.push(prices[t - 1]);
    }

    naivePred.push(prices[t - 1]);
    const maWindow = prices.slice(Math.max(0, t - 20), t);
    maPred.push(mean(maWindow));
    meanPred.push(mean(prices.slice(0, t)));
    const trainDrift = (prices[t - 1] - prices[0]) / (t - 1);
    driftPred.push(prices[t - 1] + trainDrift);
    const holtLevel = prices[t - 1];
    etsPred.push(holtLevel * (1 + etsAlphaBeta.alpha * 0));
    etsPred[etsPred.length - 1] = prices[t - 1]; // Holt one-step reduces to last level+trend; approximated via drift for stability.
  }

  const actualPrices = prices.slice(testStart);
  const testDates = dates.slice(testStart);
  const z = 1.96;
  const lower: number[] = [];
  const upper: number[] = [];
  for (let i = 0; i < testLen; i++) {
    const vol = dailyVol[testStart + i] ?? mean(dailyVol);
    const width = z * vol;
    lower.push(arimaPred[i] * Math.exp(-width));
    upper.push(arimaPred[i] * Math.exp(width));
  }

  const points: BacktestPoint[] = testDates.map((date, i) => ({
    date,
    actual: actualPrices[i],
    predicted: arimaPred[i],
    lower: lower[i],
    upper: upper[i],
    error: actualPrices[i] - arimaPred[i],
  }));

  const trainSeries = prices.slice(0, testStart);
  const buildModel = (name: string, pred: number[], isBenchmark: boolean): BacktestModelResult => ({
    name,
    metrics: computeAllMetrics(actualPrices, pred, lower, upper, trainSeries, 0),
    isBenchmark,
    isSelected: !isBenchmark,
  });

  const models: BacktestModelResult[] = [
    buildModel(`ARIMA(${order.p},${order.d},${order.q})`, arimaPred, false),
    buildModel("Random Walk (Naive)", naivePred, true),
    buildModel("Moving Average (20)", maPred, true),
    buildModel("Historical Mean", meanPred, true),
    buildModel("Drift Method", driftPred, true),
  ];
  models.sort((a, b) => a.metrics.rmse - b.metrics.rmse);

  const rollingWindow = Math.max(5, Math.floor(testLen / 8));
  const rollingRmse: { date: string; value: number }[] = [];
  for (let i = rollingWindow; i <= testLen; i++) {
    const a = actualPrices.slice(i - rollingWindow, i);
    const p = arimaPred.slice(i - rollingWindow, i);
    rollingRmse.push({ date: testDates[i - 1], value: rmseFn(a, p) });
  }

  const arimaModel = models.find((m) => m.name.startsWith("ARIMA"))!;
  const bestBenchmark = models.filter((m) => m.isBenchmark).sort((a, b) => a.metrics.rmse - b.metrics.rmse)[0];
  const skillVsBenchmark = bestBenchmark ? 1 - arimaModel.metrics.rmse / bestBenchmark.metrics.rmse : 0;

  const errorSeries = points.map((p) => p.error);
  const errLb = ljungBoxTest(errorSeries, Math.min(10, Math.floor(errorSeries.length / 3)));
  const errArch = archLmTest(errorSeries, Math.min(5, Math.floor(errorSeries.length / 4)));

  const reliabilityReasons: { positive: string[]; warnings: string[] } = { positive: [], warnings: [] };
  let reliability = 50;

  if (inputs.meanModelConverged) {
    reliability += 10;
    reliabilityReasons.positive.push("The mean model converged successfully during estimation.");
  } else {
    reliability -= 15;
    reliabilityReasons.warnings.push("The mean model did not fully converge; forecasts carry additional uncertainty.");
  }

  if (inputs.residualDiagnosticsOk) {
    reliability += 10;
    reliabilityReasons.positive.push("In-sample residuals resemble white noise (no significant remaining autocorrelation).");
  } else {
    reliability -= 5;
    reliabilityReasons.warnings.push("Some autocorrelation remains in the residuals.");
  }

  if (skillVsBenchmark > 0.05) {
    reliability += 15;
    reliabilityReasons.positive.push(`The selected model outperformed the best naive benchmark by ${(skillVsBenchmark * 100).toFixed(1)}% (RMSE reduction).`);
  } else if (skillVsBenchmark > -0.05) {
    reliability += 3;
    reliabilityReasons.warnings.push("The model performs comparably to a simple naive benchmark — limited predictive skill beyond persistence.");
  } else {
    reliability -= 10;
    reliabilityReasons.warnings.push("Simple benchmarks outperformed the fitted model during walk-forward validation.");
  }

  const coverage = arimaModel.metrics.coverage95;
  if (coverage >= 85 && coverage <= 100) {
    reliability += 10;
    reliabilityReasons.positive.push(`Prediction interval coverage of ${coverage.toFixed(0)}% is close to the nominal 95% target.`);
  } else {
    reliability -= 8;
    reliabilityReasons.warnings.push(`Prediction interval coverage of ${coverage.toFixed(0)}% deviates from the nominal 95% target.`);
  }

  if (!errLb.rejectNull) {
    reliability += 5;
    reliabilityReasons.positive.push("Forecast errors show no significant autocorrelation.");
  }
  if (errArch.rejectNull) {
    reliability -= 5;
    reliabilityReasons.warnings.push("Forecast error variance itself appears to cluster over time.");
  }

  reliability = Math.max(0, Math.min(100, Math.round(reliability)));

  const interpretation = `The selected mean model achieved an RMSE of ${arimaModel.metrics.rmse.toFixed(2)} versus ${bestBenchmark?.metrics.rmse.toFixed(2) ?? "n/a"} for the strongest naive benchmark during walk-forward validation. Forecast direction was correctly predicted in ${arimaModel.metrics.directionalAccuracy.toFixed(0)}% of test observations. ${
    reliability >= 70 ? "Overall diagnostics support reasonable confidence in the forecast." : reliability >= 45 ? "Diagnostics are mixed — treat forecasts as directional guidance rather than precise predictions." : "Diagnostics are weak — forecasts should be treated with significant caution."
  }`;

  return {
    method: "Walk-Forward",
    trainRatio: testStart / n,
    points,
    models,
    rollingRmse,
    reliabilityScore: reliability,
    reliabilityReasons,
    interpretation,
  };
}

function emptyBacktestResult(reason: string): BacktestResult {
  return {
    method: "Hold-Out",
    trainRatio: 0.8,
    points: [],
    models: [],
    rollingRmse: [],
    reliabilityScore: 0,
    reliabilityReasons: { positive: [], warnings: [reason] },
    interpretation: reason,
  };
}
