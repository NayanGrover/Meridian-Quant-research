import type { DescriptiveStats, DistributionAnalysis, HistogramBin, HypothesisTestResult, TrendAnalysis, TrendSeriesPoint, OhlcvBar } from "./types";
import { mean, variance, stdDev, quantile, skewness, kurtosis, chiSquareCdf, normalInv, normalCdf } from "./math";

export function computeDescriptiveStats(x: number[], annualize = false): DescriptiveStats {
  const n = x.length;
  const sorted = [...x].sort((a, b) => a - b);
  const m = mean(x);
  const v = variance(x);
  const sd = Math.sqrt(v);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const mad = mean(x.map((v2) => Math.abs(v2 - m)));
  const stats: DescriptiveStats = {
    n,
    mean: m,
    median: quantile(sorted, 0.5),
    variance: v,
    stdDev: sd,
    coefficientOfVariation: m !== 0 ? sd / Math.abs(m) : NaN,
    min: sorted[0],
    max: sorted[n - 1],
    range: sorted[n - 1] - sorted[0],
    q1,
    q3,
    iqr: q3 - q1,
    meanAbsoluteDeviation: mad,
    skewness: skewness(x),
    kurtosis: kurtosis(x) + 3,
    excessKurtosis: kurtosis(x),
  };
  if (annualize) {
    stats.annualizedVol = sd * Math.sqrt(252) * 100;
    stats.annualizedReturn = m * 252 * 100;
  }
  return stats;
}

export function buildHistogram(x: number[], binCount = 30): HistogramBin[] {
  const min = Math.min(...x);
  const max = Math.max(...x);
  const width = (max - min) / binCount || 1;
  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, i) => ({
    x0: min + i * width,
    x1: min + (i + 1) * width,
    count: 0,
    density: 0,
  }));
  for (const v of x) {
    let idx = Math.floor((v - min) / width);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    bins[idx].count++;
  }
  const n = x.length;
  for (const b of bins) b.density = b.count / (n * width);
  return bins;
}

export function buildQqPlot(x: number[]): { theoretical: number; sample: number }[] {
  const sorted = [...x].sort((a, b) => a - b);
  const n = sorted.length;
  const m = mean(x);
  const sd = stdDev(x);
  return sorted.map((v, i) => {
    const p = (i + 0.5) / n;
    return { theoretical: m + sd * normalInv(p), sample: v };
  });
}

// Jarque-Bera normality test.
export function jarqueBeraTest(x: number[], alpha = 0.05): HypothesisTestResult {
  const n = x.length;
  const s = skewness(x);
  const k = kurtosis(x); // excess kurtosis
  const jb = (n / 6) * (s * s + (k * k) / 4);
  const pValue = 1 - chiSquareCdf(jb, 2);
  const reject = pValue < alpha;
  return {
    name: "Jarque-Bera Test",
    statistic: jb,
    pValue,
    nullHypothesis: "The data is normally distributed (skewness = 0, excess kurtosis = 0).",
    altHypothesis: "The data does not follow a normal distribution.",
    decision: reject ? "Reject the null hypothesis" : "Fail to reject the null hypothesis",
    rejectNull: reject,
    significanceLevel: alpha,
    explanation: "Tests whether sample skewness and kurtosis match those of a normal distribution.",
    interpretation: reject
      ? "Returns deviate significantly from normality — expect fatter tails and/or asymmetry than a Gaussian model implies, which is typical for financial returns."
      : "The distribution of returns is statistically indistinguishable from normal at this sample size.",
  };
}

// Simplified Kolmogorov-Smirnov one-sample test against a fitted normal distribution.
export function ksNormalTest(x: number[], alpha = 0.05): HypothesisTestResult {
  const n = x.length;
  const m = mean(x);
  const sd = stdDev(x);
  const sorted = [...x].sort((a, b) => a - b);
  let dMax = 0;
  for (let i = 0; i < n; i++) {
    const cdf = normalCdf((sorted[i] - m) / sd);
    const empiricalUpper = (i + 1) / n;
    const empiricalLower = i / n;
    dMax = Math.max(dMax, Math.abs(cdf - empiricalUpper), Math.abs(cdf - empiricalLower));
  }
  // Asymptotic p-value approximation (Marsaglia et al. simplification).
  const lambda = (Math.sqrt(n) + 0.12 + 0.11 / Math.sqrt(n)) * dMax;
  let pValue = 0;
  for (let k = 1; k <= 100; k++) {
    pValue += 2 * (-1) ** (k - 1) * Math.exp(-2 * k * k * lambda * lambda);
  }
  pValue = Math.min(1, Math.max(0, pValue));
  const reject = pValue < alpha;
  return {
    name: "Kolmogorov-Smirnov Test",
    statistic: dMax,
    pValue,
    nullHypothesis: "The sample is drawn from a normal distribution with the sample mean and standard deviation.",
    altHypothesis: "The sample does not come from that normal distribution.",
    decision: reject ? "Reject the null hypothesis" : "Fail to reject the null hypothesis",
    rejectNull: reject,
    significanceLevel: alpha,
    explanation: "Compares the empirical cumulative distribution of returns against a fitted normal curve.",
    interpretation: reject
      ? "The empirical return distribution departs materially from a normal curve."
      : "The empirical distribution is reasonably well approximated by a normal curve.",
  };
}

// ---------------------------------------------------------------------
// Trend analysis: SMA, EMA, EWMA, LOWESS, rolling statistics.
// ---------------------------------------------------------------------
function toSeries(bars: OhlcvBar[], values: number[]): TrendSeriesPoint[] {
  return bars.map((b, i) => ({ date: b.date, value: Number.isFinite(values[i]) ? values[i] : null }));
}

export function simpleMovingAverage(values: number[], window: number): number[] {
  const out = new Array(values.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= window) sum -= values[i - window];
    if (i >= window - 1) out[i] = sum / window;
  }
  return out;
}

export function exponentialMovingAverage(values: number[], window: number): number[] {
  const out = new Array(values.length).fill(NaN);
  const k = 2 / (window + 1);
  let prev: number | null = null;
  for (let i = 0; i < values.length; i++) {
    if (prev === null) {
      prev = values[i];
    } else {
      prev = values[i] * k + prev * (1 - k);
    }
    out[i] = prev;
  }
  return out;
}

export function ewma(values: number[], decay = 0.94): number[] {
  const out = new Array(values.length).fill(NaN);
  let prev: number | null = null;
  for (let i = 0; i < values.length; i++) {
    if (prev === null) prev = values[i];
    else prev = decay * prev + (1 - decay) * values[i];
    out[i] = prev;
  }
  return out;
}

// LOWESS (locally weighted scatterplot smoothing) with tricube weights.
export function lowess(values: number[], fraction = 0.1): number[] {
  const n = values.length;
  const bandwidth = Math.max(3, Math.round(fraction * n));
  const out = new Array(n).fill(NaN);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - bandwidth);
    const hi = Math.min(n - 1, i + bandwidth);
    const maxDist = Math.max(i - lo, hi - i) || 1;
    let wSum = 0;
    let wxSum = 0;
    let wxxSum = 0;
    let wySum = 0;
    let wxySum = 0;
    for (let j = lo; j <= hi; j++) {
      const d = Math.abs(j - i) / maxDist;
      const w = d < 1 ? Math.pow(1 - Math.pow(d, 3), 3) : 0;
      wSum += w;
      wxSum += w * j;
      wxxSum += w * j * j;
      wySum += w * values[j];
      wxySum += w * j * values[j];
    }
    const denom = wSum * wxxSum - wxSum * wxSum;
    if (Math.abs(denom) < 1e-9) {
      out[i] = wySum / wSum;
    } else {
      const slope = (wSum * wxySum - wxSum * wySum) / denom;
      const intercept = (wySum - slope * wxSum) / wSum;
      out[i] = intercept + slope * i;
    }
  }
  return out;
}

export function rollingStdDev(values: number[], window: number): number[] {
  const out = new Array(values.length).fill(NaN);
  for (let i = window - 1; i < values.length; i++) {
    const slice = values.slice(i - window + 1, i + 1);
    out[i] = stdDev(slice);
  }
  return out;
}

export function rollingSharpe(returns: number[], window: number, riskFreeDaily = 0): number[] {
  const out = new Array(returns.length).fill(NaN);
  for (let i = window - 1; i < returns.length; i++) {
    const slice = returns.slice(i - window + 1, i + 1);
    const m = mean(slice) - riskFreeDaily;
    const sd = stdDev(slice);
    out[i] = sd > 0 ? (m / sd) * Math.sqrt(252) : 0;
  }
  return out;
}

export function computeTrendAnalysis(bars: OhlcvBar[], returns: number[]): TrendAnalysis {
  const closes = bars.map((b) => b.adjClose);
  const smaWindows = [20, 50, 100, 200];
  const emaWindows = [20, 50, 100];

  const sma: Record<string, TrendSeriesPoint[]> = {};
  for (const w of smaWindows) sma[`SMA${w}`] = toSeries(bars, simpleMovingAverage(closes, w));

  const ema: Record<string, TrendSeriesPoint[]> = {};
  for (const w of emaWindows) ema[`EMA${w}`] = toSeries(bars, exponentialMovingAverage(closes, w));

  const ewmaSeries = toSeries(bars, ewma(closes, 0.94));
  const lowessSeries = toSeries(bars, lowess(closes, 0.08));
  const returnBars = bars.slice(1);
  const rollingVol = toSeries(returnBars, rollingStdDev(returns, 20).map((v) => (Number.isFinite(v) ? v * Math.sqrt(252) * 100 : NaN)));
  const rollingSharpeSeries = toSeries(returnBars, rollingSharpe(returns, 60));

  const last = closes[closes.length - 1];
  const sma50 = sma["SMA50"][sma["SMA50"].length - 1]?.value;
  const sma200 = sma["SMA200"][sma["SMA200"].length - 1]?.value;
  let currentTrend: TrendAnalysis["currentTrend"] = "Sideways";
  if (sma50 && sma200) {
    if (last > sma50 && sma50 > sma200) currentTrend = "Uptrend";
    else if (last < sma50 && sma50 < sma200) currentTrend = "Downtrend";
  }

  const interpretation =
    currentTrend === "Uptrend"
      ? "The asset is trading above its short- and long-term moving averages, consistent with a persistent uptrend."
      : currentTrend === "Downtrend"
      ? "The asset is trading below its short- and long-term moving averages, consistent with a persistent downtrend."
      : "Price is oscillating around its moving averages without a clearly established directional trend.";

  return {
    sma,
    ema,
    ewma: ewmaSeries,
    lowess: lowessSeries,
    rollingVolatility: rollingVol,
    rollingSharpe: rollingSharpeSeries,
    currentTrend,
    interpretation,
  };
}

export function computeDistributionAnalysis(prices: number[], returns: number[]): DistributionAnalysis {
  const priceStats = computeDescriptiveStats(prices);
  const returnStats = computeDescriptiveStats(returns, true);
  const jb = jarqueBeraTest(returns);
  const ks = ksNormalTest(returns);
  const histogram = buildHistogram(returns, 40);
  const qqPlot = buildQqPlot(returns);

  const interpretation = `${jb.interpretation} ${
    returnStats.skewness > 0.1
      ? "The distribution is positively skewed, indicating occasional unusually large positive returns."
      : returnStats.skewness < -0.1
      ? "The distribution is negatively skewed, indicating occasional unusually large negative returns (downside risk)."
      : "The distribution is roughly symmetric."
  } Excess kurtosis of ${returnStats.excessKurtosis.toFixed(2)} indicates ${
    returnStats.excessKurtosis > 1 ? "heavy tails — extreme moves are more likely than a normal model would suggest." : "tail behaviour close to a normal distribution."
  }`;

  return { priceStats, returnStats, normalityTests: [jb, ks], histogram, qqPlot, interpretation };
}
