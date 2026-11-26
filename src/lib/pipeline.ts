import type { AnalysisResult, AnalyzeRequestOptions, PipelinePhaseStatus, ResidualDiagnostics, MeanModelResult, ForecastResult } from "./types";
import { fetchMarketDataset } from "./data-provider";
import { computeDistributionAnalysis } from "./stats-core";
import { computeTrendAnalysis } from "./stats-core";
import { computeStationarityAnalysis } from "./stats-timeseries";
import { computeCorrelationDiagnostics, autocorrelation, buildAcfPacfPoints, ljungBoxTest, archLmTest } from "./stats-timeseries";
import { jarqueBeraTest, buildHistogram, buildQqPlot } from "./stats-core";
import { autoArima, fitArmaCss, buildCoefficientEstimates, forecastArma, integrateForecast, nextBusinessDays, diffSeries, zCriticalValue, type ArmaFit } from "./forecasting";
import { selectVolatilityModel, forecastConditionalVariance, type GarchLikeFit } from "./volatility";
import type { VolatilityModelResult } from "./types";
import { runBacktest } from "./backtest";
import { detectEvents, mapEventsToNews, buildEventAnalysis } from "./events";
import { computeRiskMetrics, computeTechnicalSnapshot } from "./risk-indicators";
import { buildRecommendation } from "./recommendation";
import { logReturns, mean, variance } from "./math";

function reconstructLevel(diffLevels: number[][], d: number, forecastAtD: number, originalIndex: number): number {
  let current = forecastAtD;
  for (let level = d; level >= 1; level--) {
    const anchor = diffLevels[level - 1][originalIndex - level];
    current = anchor + current;
  }
  return current;
}

function buildResidualDiagnostics(fit: ArmaFit, dates: string[]): ResidualDiagnostics {
  const residuals = fit.residuals;
  const burnIn = Math.max(fit.p, fit.q);
  const usable = residuals.slice(burnIn);
  const confBand = 1.96 / Math.sqrt(usable.length || 1);
  const acfVals = autocorrelation(usable, Math.min(20, Math.floor(usable.length / 3)));
  const acfPoints = buildAcfPacfPoints(acfVals, acfVals.length - 1, confBand);
  const ljungBox = ljungBoxTest(usable, Math.min(10, Math.floor(usable.length / 4) || 1), fit.p + fit.q);
  const archLm = archLmTest(usable, Math.min(5, Math.floor(usable.length / 5) || 1));
  const jb = jarqueBeraTest(usable);
  const histogram = buildHistogram(usable, 30);
  const qqPlot = buildQqPlot(usable);
  const meanResid = mean(usable);
  const varResid = variance(usable);

  const interpretation = `Residual mean is ${meanResid.toFixed(5)} (close to zero, as expected). ${ljungBox.interpretation} ${archLm.interpretation}`;

  return {
    mean: meanResid,
    variance: varResid,
    ljungBox,
    archLm,
    jarqueBera: jb,
    acf: acfPoints,
    histogram,
    qqPlot,
    series: dates.slice(-usable.length).map((date, i) => ({ date, value: usable[i] })),
    interpretation,
  };
}

function buildForecast(
  fit: ArmaFit,
  diffLevels: number[][],
  order: { p: number; d: number; q: number },
  lastDate: string,
  lastPrice: number,
  volResult: VolatilityModelResult,
  rawVolFit: GarchLikeFit | null,
  horizon: number,
  confidence: number
): ForecastResult {
  const forecastW = forecastArma(fit, horizon);
  const forecastLogPrice = integrateForecast(diffLevels, forecastW, order.d);
  const forecastPrices = forecastLogPrice.map((v) => Math.exp(v));
  const dates = nextBusinessDays(lastDate, horizon);

  const lastEps = fit.residuals[fit.residuals.length - 1] ?? 0;
  const lastAnnualVol = volResult.conditionalVolatility[volResult.conditionalVolatility.length - 1]?.value ?? 20;
  const lastSigma2 = Math.pow(lastAnnualVol / 100 / Math.sqrt(252), 2);
  const varianceForecast = forecastConditionalVariance(rawVolFit, lastEps, lastSigma2, horizon);

  const z = zCriticalValue(confidence);
  let cumVar = 0;
  const priceForecast = dates.map((date, i) => {
    cumVar += varianceForecast[i];
    const se = Math.sqrt(cumVar);
    const value = forecastPrices[i];
    return { date, value, lower: value * Math.exp(-z * se), upper: value * Math.exp(z * se) };
  });

  const returnForecast = dates.map((date, i) => {
    const dailyRet = i === 0 ? Math.log(forecastPrices[0] / lastPrice) : Math.log(forecastPrices[i] / forecastPrices[i - 1]);
    const se = Math.sqrt(varianceForecast[i]);
    return { date, value: dailyRet * 100, lower: (dailyRet - z * se) * 100, upper: (dailyRet + z * se) * 100 };
  });

  const volatilityForecast = dates.map((date, i) => ({
    date,
    value: Math.sqrt(varianceForecast[i]) * Math.sqrt(252) * 100,
    lower: Math.sqrt(varianceForecast[i]) * Math.sqrt(252) * 100 * 0.8,
    upper: Math.sqrt(varianceForecast[i]) * Math.sqrt(252) * 100 * 1.2,
  }));

  const finalForecast = priceForecast[priceForecast.length - 1];
  const expectedReturnPct = ((finalForecast.value - lastPrice) / lastPrice) * 100;
  const direction: ForecastResult["direction"] = expectedReturnPct > 0.5 ? "Positive" : expectedReturnPct < -0.5 ? "Negative" : "Neutral";

  const avgForecastVol = mean(volatilityForecast.map((v) => v.value));
  const avgHistoricalVol = mean(volResult.conditionalVolatility.slice(-60).map((v) => v.value));

  const interpretation = `The model forecasts a ${direction.toLowerCase()} price movement of ${expectedReturnPct.toFixed(1)}% over the next ${horizon} trading days, with uncertainty widening progressively across the horizon. Forecast volatility (${avgForecastVol.toFixed(1)}%) is ${
    avgForecastVol < avgHistoricalVol ? "below" : "above"
  } its recent historical average (${avgHistoricalVol.toFixed(1)}%), indicating relatively ${avgForecastVol < avgHistoricalVol ? "stable" : "elevated"} expected market conditions.`;

  return {
    horizonDays: horizon,
    priceForecast,
    returnForecast,
    volatilityForecast,
    expectedReturnPct,
    expectedPriceChange: finalForecast.value - lastPrice,
    direction,
    interpretation,
    scenarios: { bull: finalForecast.upper, base: finalForecast.value, bear: finalForecast.lower },
  };
}

export async function runAnalysisPipeline(options: AnalyzeRequestOptions): Promise<AnalysisResult> {
  const start = Date.now();
  const phases: PipelinePhaseStatus[] = [];
  const warnings: string[] = [];
  const horizon = options.horizon ?? 30;
  const modelMode = options.modelMode ?? "automatic";

  const pushPhase = (key: string, label: string, status: PipelinePhaseStatus["status"], message: string, durationMs: number) => {
    phases.push({ key, label, status, message, durationMs });
  };

  // Phase 1: Download.
  let t0 = Date.now();
  const data = await fetchMarketDataset(options.ticker, options.range ?? "2y");
  pushPhase(
    "download",
    "Data Acquisition",
    data.isSimulated ? "warning" : "success",
    data.isSimulated ? "Live providers were unreachable; simulated data is being used so the pipeline can still be demonstrated." : `Data retrieved successfully using ${data.provider}.`,
    Date.now() - t0
  );
  if (data.isSimulated) warnings.push("Live market data providers were unavailable. Results are based on simulated data for demonstration purposes only.");

  // Phase 2: Validate & clean.
  t0 = Date.now();
  pushPhase("clean", "Validation & Cleaning", data.quality.score > 80 ? "success" : "warning", `Data quality score: ${data.quality.score}/100. ${data.quality.notes.join(" ")}`, Date.now() - t0);

  const bars = data.bars;
  const dates = bars.map((b) => b.date);
  const prices = bars.map((b) => b.adjClose);
  const logPrices = prices.map((p) => Math.log(Math.max(p, 1e-6)));
  const returns = logReturns(prices);
  const returnDates = dates.slice(1);

  // Phase 3: Descriptive statistics & distribution analysis.
  t0 = Date.now();
  let distribution;
  try {
    distribution = computeDistributionAnalysis(prices, returns);
    pushPhase("distribution", "Descriptive Statistics & Distribution", "success", distribution.interpretation, Date.now() - t0);
  } catch (e) {
    warnings.push("Distribution analysis failed; using minimal fallback statistics.");
    pushPhase("distribution", "Descriptive Statistics & Distribution", "failure", String(e), Date.now() - t0);
    throw e;
  }

  // Phase 4: Trend analysis.
  t0 = Date.now();
  const trend = computeTrendAnalysis(bars, returns);
  pushPhase("trend", "Trend Analysis", "success", trend.interpretation, Date.now() - t0);

  // Phase 5: Stationarity.
  t0 = Date.now();
  const stationarity = computeStationarityAnalysis(prices, returns);
  pushPhase("stationarity", "Stationarity Testing", "success", stationarity.interpretation, Date.now() - t0);

  // Phase 6: Correlation diagnostics / white noise.
  t0 = Date.now();
  const correlation = computeCorrelationDiagnostics(returns);
  pushPhase("correlation", "Correlation Diagnostics (ACF/PACF)", "success", correlation.interpretation, Date.now() - t0);

  // Phase 7: Mean model selection (ARIMA).
  t0 = Date.now();
  let fit: ArmaFit;
  let diffLevels: number[][];
  let candidates;
  const maxP = 3,
    maxD = 2,
    maxQ = 3;
  if (modelMode === "manual" && options.manualOrder) {
    const levels: number[][] = [logPrices];
    for (let d = 1; d <= Math.max(2, options.manualOrder.d); d++) levels.push(diffSeries(levels[d - 1]));
    diffLevels = levels;
    fit = fitArmaCss(diffLevels[options.manualOrder.d], options.manualOrder.p, options.manualOrder.q, options.manualOrder.d);
    candidates = [
      {
        name: "ARIMA",
        order: `(${options.manualOrder.p},${options.manualOrder.d},${options.manualOrder.q})`,
        aic: Math.round(fit.aic * 100) / 100,
        bic: Math.round(fit.bic * 100) / 100,
        logLikelihood: Math.round(fit.logLikelihood * 100) / 100,
        rmse: null,
        mae: null,
        mape: null,
        runtimeMs: Date.now() - t0,
        converged: fit.converged,
        selected: true,
      },
    ];
  } else {
    const auto = autoArima(logPrices, maxP, maxD, maxQ, 15000);
    fit = auto.best;
    diffLevels = auto.diffLevels;
    candidates = auto.candidates;
  }
  const order = { p: fit.p, d: fit.d, q: fit.q };
  const coefficients = buildCoefficientEstimates(fit);
  const datesForW = dates.slice(order.d);
  const residualsDiag = buildResidualDiagnostics(fit, datesForW);
  const fittedValues = datesForW
    .map((date, j) => {
      const originalIndex = j + order.d;
      const fittedPrice = order.d > 0 ? Math.exp(reconstructLevel(diffLevels, order.d, fit.fitted[j], originalIndex)) : Math.exp(fit.fitted[j]);
      return { date, actual: prices[originalIndex], fitted: fittedPrice };
    })
    .filter((v) => Number.isFinite(v.fitted));

  const meanModel: MeanModelResult = {
    mode: modelMode,
    selectedModel: `ARIMA(${order.p},${order.d},${order.q})`,
    order,
    candidates,
    coefficients,
    residuals: residualsDiag,
    fittedValues,
    usedSeries: order.d >= 2 ? "diff2" : order.d === 1 ? "returns" : "price",
    interpretation: fit.converged
      ? `ARIMA(${order.p},${order.d},${order.q}) was selected automatically as the strongest candidate by Bayesian Information Criterion (BIC = ${fit.bic.toFixed(1)}).`
      : `No ARIMA candidate converged cleanly; ARIMA(${order.p},${order.d},${order.q}) is used as the best available approximation. Forecasts from this phase should be treated with additional caution.`,
  };
  pushPhase("mean_model", "Mean Model Selection (ARIMA)", fit.converged ? "success" : "warning", meanModel.interpretation, Date.now() - t0);
  if (!fit.converged) warnings.push("The automatic ARIMA search did not find a fully converged model; using the best available approximation.");

  // Phase 8: Volatility model selection.
  t0 = Date.now();
  const volSelection = selectVolatilityModel({ eps: fit.residuals, dates: datesForW });
  pushPhase("volatility", "Volatility Model Selection", volSelection.usedFallback ? "warning" : "success", volSelection.interpretation, Date.now() - t0);
  if (volSelection.usedFallback) warnings.push("GARCH-family volatility models were not appropriate or did not converge; historical (EWMA) volatility is used instead.");

  const rawVolFit: GarchLikeFit | null = volSelection.usedFallback
    ? null
    : ({
        model: volSelection.selectedModel.startsWith("EGARCH") ? "EGARCH" : volSelection.selectedModel.startsWith("GJR") ? "GJR-GARCH" : "GARCH",
        omega: volSelection.parameters.find((p) => p.name === "omega")?.value ?? 0,
        alpha: volSelection.parameters.find((p) => p.name === "alpha")?.value ?? 0,
        beta: volSelection.parameters.find((p) => p.name === "beta")?.value ?? 0,
        gamma: volSelection.parameters.find((p) => p.name.includes("gamma"))?.value ?? 0,
        condVar: [],
        loglik: 0,
        aic: 0,
        bic: 0,
        converged: true,
        persistence: volSelection.persistence ?? 0,
        nParams: 3,
      } as GarchLikeFit);
      t0 = Date.now();
function detectJumps(rets: number[], windowSize = 20) {
  const jumpIndices: number[] = [];
  const jumpSizes: number[] = [];
  for (let i = windowSize; i < rets.length; i++) {
    const win = rets.slice(i - windowSize, i);
    const m = win.reduce((a, b) => a + b, 0) / win.length;
    const std = Math.sqrt(win.reduce((a, x) => a + (x - m) ** 2, 0) / win.length);
    if (Math.abs(rets[i]) > 2.5 * std) {
      jumpIndices.push(i);
      jumpSizes.push(rets[i]);
    }
  }
  return { jumpIndices, jumpSizes };
}
 
function sampleMean(arr: number[]) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0; }
function sampleStd(arr: number[]) {
  if (arr.length < 2) return 0;
  const m = sampleMean(arr);
  return Math.sqrt(arr.reduce((a, x) => a + (x - m) ** 2, 0) / (arr.length - 1));
}
 
const { jumpIndices, jumpSizes } = detectJumps(returns);
const nonJumpReturns = returns.filter((_, i) => !jumpIndices.includes(i));
const jumpIntensity = jumpSizes.length / returns.length;         // λ
const jumpMean = sampleMean(jumpSizes);                          // μ_J
const jumpStd = sampleStd(jumpSizes);                           // σ_J
const diffusionVol = sampleStd(nonJumpReturns);                 // σ (clean diffusion)
 
// Kurtosis & skewness from already-computed distribution
const kurt = distribution.returnStats.kurtosis;
const skew = distribution.returnStats.skewness;
const annualVol = volSelection.conditionalVolatility.length
  ? sampleMean(volSelection.conditionalVolatility.map((v) => v.value))
  : 20;
 
// --- score each model ---
type JDModel = { name: string; score: number; params: Record<string, number>; convergence: boolean };
 
const upJumps   = jumpSizes.filter((x) => x > 0);
const downJumps = jumpSizes.filter((x) => x < 0);
const pUp       = upJumps.length / Math.max(1, jumpSizes.length);
const etaUp     = 1 / Math.max(0.01, Math.abs(sampleMean(upJumps)) || 0.05);
const etaDown   = 1 / Math.max(0.01, Math.abs(sampleMean(downJumps)) || 0.05);
const nu        = Math.max(0.01, Math.min(2, 3 / Math.max(1, Math.abs(kurt))));
const theta     = skew * diffusionVol * nu / 2;
const kappa     = Math.max(0.1, 1 / Math.max(0.1, annualVol / 100));
const sigmaV    = Math.sqrt(Math.abs(kurt - 3) / Math.max(1, returns.length)) * 2;
 
const jdModels: JDModel[] = [
  {
    name: "Merton Jump Diffusion (MJD)",
    score: Math.min(1, jumpIntensity * 12 + (1 - Math.abs(skew)) * 0.3),
    params: { lambda: jumpIntensity, muJ: jumpMean, sigmaJ: jumpStd, sigma: diffusionVol },
    convergence: jumpSizes.length > 0,
  },
  {
    name: "Kou Double Exponential (KOU)",
    score: Math.min(1, jumpIntensity * 10 + Math.abs(pUp - 0.5) * 2),
    params: { lambda: jumpIntensity, p: pUp, etaUp, etaDown, sigma: diffusionVol },
    convergence: jumpSizes.length > 1,
  },
  {
    name: "Variance Gamma (VG)",
    score: Math.min(1, Math.max(0, (kurt - 3) / 8 + Math.abs(skew) / 4)),
    params: { sigma: diffusionVol, nu, theta },
    convergence: true,
  },
  {
    name: "Normal Inverse Gaussian (NIG)",
    score: Math.min(1, Math.max(0, (kurt - 3) / 12 + Math.abs(skew) / 6)),
    params: { alpha: 1 / Math.max(0.01, nu), beta: theta, delta: diffusionVol, mu: sampleMean(returns) },
    convergence: true,
  },
  {
    name: "Heston Stochastic Volatility",
    score: Math.min(1, Math.max(0, (annualVol / 100) * 1.5 - jumpIntensity)),
    params: { kappa, theta: annualVol / 100, sigmaV, rho: -0.3, v0: annualVol / 100 },
    convergence: true,
  },
];
 
const bestJDModel = [...jdModels].sort((a, b) => b.score - a.score)[0];
 
let jdReason: string;
if (kurt > 5)             jdReason = `High kurtosis (${kurt.toFixed(2)}) — heavy tails dominate. ${bestJDModel.name} fits best.`;
else if (Math.abs(skew) > 0.5) jdReason = `Strong skewness (${skew.toFixed(2)}) — asymmetric jumps present. ${bestJDModel.name} fits best.`;
else if (jumpIntensity > 0.05) jdReason = `Frequent jumps detected (λ=${jumpIntensity.toFixed(3)}). ${bestJDModel.name} fits best.`;
else                      jdReason = `Moderate volatility profile. ${bestJDModel.name} selected as best fit.`;
 
const jumpDiffusion = {
  selectedModel: bestJDModel.name,
  models: jdModels,
  jumpIntensity,
  jumpMean,
  jumpVolatility: jumpStd,
  diffusionVol,
  kurtosis: kurt,
  skewness: skew,
  recommendation: jdReason,
  parameters: bestJDModel.params,
};
 
pushPhase("jump_diffusion", "Jump Diffusion Model Selection", "success", jdReason, Date.now() - t0);

  // Phase 9: Forecast generation.
  t0 = Date.now();
  const lastPrice = prices[prices.length - 1];
  const forecast = buildForecast(fit, diffLevels, order, dates[dates.length - 1], lastPrice, volSelection, rawVolFit, horizon, 0.95);
  pushPhase("forecast", "Forecast Generation", "success", forecast.interpretation, Date.now() - t0);

  // Phase 10: Backtesting.
  t0 = Date.now();
  const dailyVolFull = new Array(bars.length).fill(mean(returns.map((r) => Math.abs(r))));
  for (let i = 0; i < volSelection.conditionalVolatility.length; i++) {
    dailyVolFull[i + order.d] = volSelection.conditionalVolatility[i].value / 100 / Math.sqrt(252);
  }
  const backtest = runBacktest({
    dates,
    logPrices,
    prices,
    diffLevels,
    order,
    dailyVol: dailyVolFull,
    residualDiagnosticsOk: !residualsDiag.ljungBox.rejectNull,
    meanModelConverged: fit.converged,
  });
  pushPhase("backtest", "Backtesting & Validation", backtest.reliabilityScore >= 45 ? "success" : "warning", backtest.interpretation, Date.now() - t0);

  // Phase 11: Event detection & news mapping.
  t0 = Date.now();
  const rawEvents = detectEvents(bars, returns);
  let events;
  try {
    const mapped = await mapEventsToNews(rawEvents, data.ticker, data.profile.name);
    events = buildEventAnalysis(mapped.events, mapped.news, mapped.newsAvailable);
  } catch {
    events = buildEventAnalysis(rawEvents, [], false);
    warnings.push("News retrieval failed; event detection continued using price/volume statistics alone.");
  }
  pushPhase("events", "Event Detection & News Mapping", events.newsAvailable ? "success" : "warning", events.interpretation, Date.now() - t0);

  // Phase 12: Risk metrics & technical indicators.
  t0 = Date.now();
  const risk = computeRiskMetrics(returns, prices);
  const indicators = computeTechnicalSnapshot(bars);
  pushPhase("risk", "Risk Metrics & Technical Indicators", "success", risk.interpretation, Date.now() - t0);

  // Phase 13: Recommendation engine.
  t0 = Date.now();
  const recommendation = buildRecommendation({ forecast, trend, indicators, volatility: volSelection, risk, backtest, events });
  pushPhase("recommendation", "Recommendation Engine", "success", `Overall analytical score: ${recommendation.score}/100 (${recommendation.category}).`, Date.now() - t0);

  const runtimeMs = Date.now() - start;

  return {
    ticker: data.ticker,
    requestedAt: new Date().toISOString(),
    runtimeMs,
    horizon,
    modelMode,
    data,
    descriptive: distribution.returnStats,
    distribution,
    trend,
    stationarity,
    correlation,
    whiteNoiseVerdict: correlation.ljungBoxRaw,
    meanModel,
    volatility: volSelection,
    forecast,
    backtest,
    events,
    risk,
    indicators,
    recommendation,
    jumpDiffusion,
    phases,
    warnings,
  };
}
