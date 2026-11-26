import type {
  BacktestResult,
  EventAnalysis,
  ForecastResult,
  RecommendationComponent,
  RecommendationResult,
  RiskMetrics,
  TechnicalIndicatorSnapshot,
  TrendAnalysis,
  VolatilityModelResult,
} from "./types";

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, v));
}

function categoryFromScore(score: number): RecommendationResult["category"] {
  if (score >= 81) return "Strong Positive";
  if (score >= 61) return "Positive";
  if (score >= 41) return "Neutral";
  if (score >= 21) return "Negative";
  return "Strong Negative";
}

export function buildRecommendation(inputs: {
  forecast: ForecastResult;
  trend: TrendAnalysis;
  indicators: TechnicalIndicatorSnapshot;
  volatility: VolatilityModelResult;
  risk: RiskMetrics;
  backtest: BacktestResult;
  events: EventAnalysis;
}): RecommendationResult {
  const { forecast, trend, indicators, volatility, risk, backtest, events } = inputs;

  // 1. Forecast component (25%).
  const forecastDirectionScore = forecast.expectedReturnPct > 0 ? 60 + Math.min(30, forecast.expectedReturnPct * 3) : 40 + Math.max(-30, forecast.expectedReturnPct * 3);
  const forecastReliabilityAdj = (backtest.reliabilityScore - 50) * 0.3;
  const forecastScore = clampScore(forecastDirectionScore + forecastReliabilityAdj);

  // 2. Trend component (15%).
  let trendScore = 50;
  if (trend.currentTrend === "Uptrend") trendScore = 75;
  else if (trend.currentTrend === "Downtrend") trendScore = 25;
  if (indicators.priceVsSma50 === "above") trendScore += 5;
  if (indicators.priceVsSma50 === "below") trendScore -= 5;
  trendScore = clampScore(trendScore);

  // 3. Momentum component (15%).
  let momentumScore = 50;
  if (indicators.rsi !== null) {
    if (indicators.rsi > 70) momentumScore = 60; // overbought but strong
    else if (indicators.rsi < 30) momentumScore = 40; // oversold, weak momentum
    else momentumScore = 40 + (indicators.rsi - 30) * (30 / 40);
  }
  if (indicators.macd) momentumScore += indicators.macd.histogram > 0 ? 8 : -8;
  momentumScore = clampScore(momentumScore);

  // 4. Volatility component (15%) — lower relative volatility scores higher (stability).
  const lastVol = volatility.conditionalVolatility[volatility.conditionalVolatility.length - 1]?.value ?? 20;
  const avgVol = volatility.conditionalVolatility.reduce((a, v) => a + v.value, 0) / Math.max(1, volatility.conditionalVolatility.length);
  const relativeVol = avgVol > 0 ? lastVol / avgVol : 1;
  let volatilityScore = 70 - (relativeVol - 1) * 60;
  if (lastVol > 60) volatilityScore -= 15; // extremely high absolute volatility is inherently riskier
  volatilityScore = clampScore(volatilityScore);

  // 5. Risk component (10%).
  let riskScore = 60;
  riskScore -= Math.min(30, Math.abs(risk.maxDrawdown) * 0.4);
  riskScore += Math.max(-20, Math.min(20, risk.sharpeRatio * 10));
  riskScore = clampScore(riskScore);

  // 6. Backtesting component (10%).
  const backtestScore = clampScore(backtest.reliabilityScore);

  // 7. Event/news component (10%).
  let eventScore = 55;
  if (events.totalDetected > 0) {
    const netSentiment = events.positiveCount - events.negativeCount;
    eventScore = 55 + Math.max(-30, Math.min(30, netSentiment * 6));
    const positiveNews = events.news.filter((n) => n.sentiment === "Positive").length;
    const negativeNews = events.news.filter((n) => n.sentiment === "Negative").length;
    eventScore += Math.max(-10, Math.min(10, (positiveNews - negativeNews) * 2));
  }
  eventScore = clampScore(eventScore);

  const components: RecommendationComponent[] = [
    { name: "Forecast Model", weight: 0.25, score: forecastScore, weightedScore: forecastScore * 0.25, detail: forecast.interpretation },
    { name: "Trend Analysis", weight: 0.15, score: trendScore, weightedScore: trendScore * 0.15, detail: trend.interpretation },
    { name: "Momentum", weight: 0.15, score: momentumScore, weightedScore: momentumScore * 0.15, detail: `${indicators.rsiInterpretation} ${indicators.macdInterpretation}` },
    { name: "Volatility", weight: 0.15, score: volatilityScore, weightedScore: volatilityScore * 0.15, detail: volatility.interpretation },
    { name: "Risk Metrics", weight: 0.1, score: riskScore, weightedScore: riskScore * 0.1, detail: risk.interpretation },
    { name: "Backtesting Performance", weight: 0.1, score: backtestScore, weightedScore: backtestScore * 0.1, detail: backtest.interpretation },
    { name: "Events & News Context", weight: 0.1, score: eventScore, weightedScore: eventScore * 0.1, detail: events.interpretation },
  ];

  const finalScore = clampScore(components.reduce((a, c) => a + c.weightedScore, 0));
  const category = categoryFromScore(finalScore);

  const confidenceBase = (backtest.reliabilityScore + (volatility.usedFallback ? 60 : 80)) / 2;
  const confidence = clampScore(confidenceBase - Math.abs(50 - finalScore) * 0.1);

  const positiveFactors: string[] = [];
  const riskFactors: string[] = [];

  if (forecastScore > 60) positiveFactors.push(`Forecast model predicts a ${forecast.direction.toLowerCase()} price movement of ${forecast.expectedReturnPct.toFixed(1)}% over the selected horizon.`);
  if (trendScore > 60) positiveFactors.push("Price remains above key long-term moving averages, consistent with a persistent uptrend.");
  if (backtestScore > 65) positiveFactors.push("Historical backtesting shows the model outperforms naive benchmarks with acceptable accuracy.");
  if (eventScore > 60) positiveFactors.push("Recent detected events and news sentiment skew positive.");
  if (momentumScore > 60) positiveFactors.push("Momentum indicators (RSI/MACD) are constructive.");

  if (volatilityScore < 45) riskFactors.push("Volatility is elevated relative to its recent historical average, increasing forecast uncertainty.");
  if (forecast.priceForecast.length > 0) {
    const last = forecast.priceForecast[forecast.priceForecast.length - 1];
    const widthPct = ((last.upper - last.lower) / last.value) * 100;
    if (widthPct > 15) riskFactors.push(`Forecast uncertainty widens meaningfully by the end of the horizon (±${(widthPct / 2).toFixed(1)}% around the point forecast).`);
  }
  if (backtestScore < 45) riskFactors.push("Backtested forecasting performance was weak relative to simple benchmarks.");
  if (Math.abs(risk.maxDrawdown) > 25) riskFactors.push(`Historical maximum drawdown of ${risk.maxDrawdown.toFixed(1)}% highlights meaningful downside risk during adverse periods.`);
  if (events.negativeCount > events.positiveCount) riskFactors.push("Negative extreme events outnumber positive ones over the analysed history.");
  if (riskFactors.length === 0) riskFactors.push("No material statistical red flags were identified, but markets can move unpredictably regardless of historical patterns.");
  if (positiveFactors.length === 0) positiveFactors.push("No strong positive signals were identified across the analytical components examined.");

  const risks = [
    "Forecast uncertainty increases substantially over longer horizons.",
    "Historical statistical relationships may not persist into the future.",
    "Unexpected geopolitical, economic, or company-specific events can invalidate model assumptions.",
    "Market prices can move unpredictably regardless of statistical evidence.",
  ];

  const shortTermScore = clampScore(momentumScore * 0.5 + forecastScore * 0.3 + eventScore * 0.2);
  const mediumTermScore = finalScore;
  const longTermScore = clampScore(trendScore * 0.45 + volatilityScore * 0.25 + riskScore * 0.3);

  return {
    score: Math.round(finalScore * 10) / 10,
    category,
    confidence: Math.round(confidence * 10) / 10,
    components,
    positiveFactors,
    riskFactors,
    risks,
    investmentHorizons: {
      shortTerm: { score: Math.round(shortTermScore), category: categoryFromScore(shortTermScore) },
      mediumTerm: { score: Math.round(mediumTermScore), category: categoryFromScore(mediumTermScore) },
      longTerm: { score: Math.round(longTermScore), category: categoryFromScore(longTermScore) },
    },
    disclaimer:
      "This analysis is generated using statistical models and historical data. It is intended for educational and research purposes only. It is not investment advice, and the developers are not SEBI-registered investment advisors.",
  };
}
