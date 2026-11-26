// Core shared types for the quantitative analysis pipeline.
// Every provider, model and UI component consumes these standardized shapes
// so that internals (Yahoo Finance, synthetic fallback, future providers)
// never leak provider-specific quirks to the rest of the application.

export interface OhlcvBar {
  date: string; // ISO date (YYYY-MM-DD)
  open: number;
  high: number;
  low: number;
  close: number;
  adjClose: number;
  volume: number;
}

export interface CorporateAction {
  date: string;
  type: "dividend" | "split";
  amount?: number;
  ratio?: string;
}

export interface CompanyProfile {
  ticker: string;
  name: string;
  exchange: string;
  currency: string;
  country?: string;
  sector?: string;
  industry?: string;
  marketCap?: number;
  sharesOutstanding?: number;
  week52High?: number;
  week52Low?: number;
  beta?: number;
  peRatio?: number;
  bookValue?: number;
  dividendYield?: number;
  logoUrl?: string;
  assetType?: "EQUITY" | "ETF" | "INDEX" | "CRYPTOCURRENCY" | "CURRENCY" | "OTHER";
}

export interface SearchResultItem {
  ticker: string;
  name: string;
  exchange: string;
  currency: string;
  country?: string;
  sector?: string;
  assetType?: string;
  score?: number;
}

export interface DataQualityReport {
  score: number;
  missingObservations: number;
  duplicatesRemoved: number;
  forwardFilled: number;
  negativeOrZeroRemoved: number;
  usedAdjustedClose: boolean;
  notes: string[];
}

export interface MarketDataset {
  ticker: string;
  provider: "Yahoo Finance" | "Stooq" | "Simulated Data";
  isSimulated: boolean;
  profile: CompanyProfile;
  bars: OhlcvBar[];
  corporateActions: CorporateAction[];
  quality: DataQualityReport;
  downloadedAt: string;
  quote?: {
    price: number;
    previousClose: number;
    change: number;
    changePercent: number;
    marketState?: string;
  };
}

export interface HypothesisTestResult {
  name: string;
  statistic: number;
  pValue: number | null;
  nullHypothesis: string;
  altHypothesis: string;
  decision: string;
  rejectNull: boolean;
  significanceLevel: number;
  explanation: string;
  interpretation: string;
  criticalValues?: Record<string, number>;
  extra?: Record<string, number | string>;
}

export interface DescriptiveStats {
  n: number;
  mean: number;
  median: number;
  variance: number;
  stdDev: number;
  coefficientOfVariation: number;
  min: number;
  max: number;
  range: number;
  q1: number;
  q3: number;
  iqr: number;
  meanAbsoluteDeviation: number;
  skewness: number;
  kurtosis: number;
  excessKurtosis: number;
  annualizedVol?: number;
  annualizedReturn?: number;
}

export interface HistogramBin {
  x0: number;
  x1: number;
  count: number;
  density: number;
}

export interface DistributionAnalysis {
  priceStats: DescriptiveStats;
  returnStats: DescriptiveStats;
  normalityTests: HypothesisTestResult[];
  histogram: HistogramBin[];
  qqPlot: { theoretical: number; sample: number }[];
  interpretation: string;
}

export interface TrendSeriesPoint {
  date: string;
  value: number | null;
}

export interface TrendAnalysis {
  sma: Record<string, TrendSeriesPoint[]>;
  ema: Record<string, TrendSeriesPoint[]>;
  ewma: TrendSeriesPoint[];
  lowess: TrendSeriesPoint[];
  rollingVolatility: TrendSeriesPoint[];
  rollingSharpe: TrendSeriesPoint[];
  currentTrend: "Uptrend" | "Downtrend" | "Sideways";
  interpretation: string;
}

export interface StationarityPhaseResult {
  series: "price" | "log_price" | "returns" | "diff2";
  adf: HypothesisTestResult;
  kpss: HypothesisTestResult;
  isStationary: boolean;
}

export interface StationarityAnalysis {
  phases: StationarityPhaseResult[];
  transformationApplied: string;
  finalSeriesUsed: "returns" | "diff2" | "price";
  interpretation: string;
}

export interface AcfPacfPoint {
  lag: number;
  value: number;
  significant: boolean;
}

export interface CorrelationDiagnostics {
  acf: AcfPacfPoint[];
  pacf: AcfPacfPoint[];
  confidenceBand: number;
  ljungBoxRaw: HypothesisTestResult;
  suggestedAr: number;
  suggestedMa: number;
  interpretation: string;
}

export interface ForecastPoint {
  date: string;
  value: number;
  lower: number;
  upper: number;
}

export interface ModelCandidate {
  name: string;
  order?: string;
  aic: number | null;
  bic: number | null;
  logLikelihood: number | null;
  rmse: number | null;
  mae: number | null;
  mape: number | null;
  runtimeMs: number;
  converged: boolean;
  selected: boolean;
  notes?: string;
}

export interface CoefficientEstimate {
  name: string;
  value: number;
  stdError: number;
  zValue: number;
  pValue: number;
  significant: boolean;
}

export interface ResidualDiagnostics {
  mean: number;
  variance: number;
  ljungBox: HypothesisTestResult;
  archLm: HypothesisTestResult;
  jarqueBera: HypothesisTestResult;
  acf: AcfPacfPoint[];
  histogram: HistogramBin[];
  qqPlot: { theoretical: number; sample: number }[];
  series: { date: string; value: number }[];
  interpretation: string;
}

export interface MeanModelResult {
  mode: "automatic" | "manual";
  selectedModel: string;
  order: { p: number; d: number; q: number };
  candidates: ModelCandidate[];
  coefficients: CoefficientEstimate[];
  residuals: ResidualDiagnostics;
  fittedValues: { date: string; actual: number; fitted: number }[];
  interpretation: string;
  usedSeries: "returns" | "diff2" | "price";
}

export interface VolatilityModelResult {
  selectedModel: string;
  attempts: {
    model: string;
    converged: boolean;
    aic: number | null;
    bic: number | null;
    logLikelihood: number | null;
    reasonRejected?: string;
  }[];
  parameters: CoefficientEstimate[];
  conditionalVolatility: { date: string; value: number }[];
  longRunVariance: number | null;
  persistence: number | null;
  halfLifeDays: number | null;
  leverageDetected: boolean;
  standardizedResidualTests: {
    ljungBox: HypothesisTestResult;
    archLm: HypothesisTestResult;
  };
  archEffectsTest: HypothesisTestResult;
  interpretation: string;
  usedFallback: boolean;
}

export interface ForecastResult {
  horizonDays: number;
  priceForecast: ForecastPoint[];
  returnForecast: ForecastPoint[];
  volatilityForecast: ForecastPoint[];
  expectedReturnPct: number;
  expectedPriceChange: number;
  direction: "Positive" | "Negative" | "Neutral";
  interpretation: string;
  scenarios: {
    bull: number;
    base: number;
    bear: number;
  };
}

export interface BacktestMetrics {
  mae: number;
  rmse: number;
  mape: number;
  smape: number;
  mase: number | null;
  medianAbsoluteError: number;
  meanForecastError: number;
  theilsU: number | null;
  directionalAccuracy: number;
  hitRatio: number;
  coverage95: number;
  runtimeMs: number;
}

export interface BacktestModelResult {
  name: string;
  metrics: BacktestMetrics;
  isBenchmark: boolean;
  isSelected: boolean;
}

export interface BacktestPoint {
  date: string;
  actual: number;
  predicted: number;
  lower: number;
  upper: number;
  error: number;
}

export interface BacktestResult {
  method: "Walk-Forward" | "Hold-Out";
  trainRatio: number;
  points: BacktestPoint[];
  models: BacktestModelResult[];
  rollingRmse: { date: string; value: number }[];
  reliabilityScore: number;
  reliabilityReasons: { positive: string[]; warnings: string[] };
  interpretation: string;
}

export interface MarketEvent {
  date: string;
  price: number;
  returnPct: number;
  zScore: number;
  volumeChangePct: number | null;
  severity: number;
  classification: "Positive Extreme" | "Negative Extreme" | "Neutral";
  possibleContext: string | null;
  newsCount: number;
}

export interface NewsArticle {
  headline: string;
  summary: string;
  source: string;
  url: string;
  publishedAt: string;
  sentiment: "Positive" | "Negative" | "Neutral";
  relatedEventDate?: string;
  relevanceScore: number;
}

export interface EventAnalysis {
  events: MarketEvent[];
  totalDetected: number;
  positiveCount: number;
  negativeCount: number;
  mostSignificant: MarketEvent | null;
  averageSeverity: number;
  news: NewsArticle[];
  newsAvailable: boolean;
  interpretation: string;
}

export interface VaRMethodResult {
  method: string;
  var95: number;
  var99: number;
  es95: number;
  es99: number;
  confidence95: { lower: number; upper: number };
  confidence99: { lower: number; upper: number };
  convergence?: number;
  parameters?: Record<string, number>;
}

export interface VaRAnalysis {
  historical: VaRMethodResult;
  parametric: VaRMethodResult;
  cornishFisher: VaRMethodResult;
  monteCarlo: VaRMethodResult;
  ensemble: VaRMethodResult;
  backtestResults: {
    violations95: number;
    violations99: number;
    coverage95: number;
    coverage99: number;
    kupiecPOF95: number | null;
    kupiecPOF99: number | null;
  };
  interpretation: string;
}

export interface RiskMetrics {
  maxDrawdown: number;
  valueAtRisk95: number;
  conditionalVaR95: number;
  sharpeRatio: number;
  sortinoRatio: number;
  calmarRatio: number;
  annualizedVolatility: number;
  varAnalysis?: VaRAnalysis;
  interpretation: string;
}

export interface TechnicalIndicatorSnapshot {
  rsi: number | null;
  rsiInterpretation: string;
  macd: { macd: number; signal: number; histogram: number } | null;
  macdInterpretation: string;
  bollinger: { upper: number; middle: number; lower: number; percentB: number } | null;
  atr: number | null;
  priceVsSma50: "above" | "below" | null;
  priceVsSma200: "above" | "below" | null;
  volumeTrend: "increasing" | "decreasing" | "flat";
}

export interface RecommendationComponent {
  name: string;
  weight: number;
  score: number;
  weightedScore: number;
  detail: string;
}

export interface RecommendationResult {
  score: number;
  category: "Strong Positive" | "Positive" | "Neutral" | "Negative" | "Strong Negative";
  confidence: number;
  components: RecommendationComponent[];
  positiveFactors: string[];
  riskFactors: string[];
  risks: string[];
  investmentHorizons: {
    shortTerm: { score: number; category: string };
    mediumTerm: { score: number; category: string };
    longTerm: { score: number; category: string };
  };
  disclaimer: string;
}

export interface PipelinePhaseStatus {
  key: string;
  label: string;
  status: "success" | "warning" | "failure" | "skipped";
  message: string;
  durationMs: number;
}

export interface AnalysisResult {
  id?: number;
  ticker: string;
  requestedAt: string;
  runtimeMs: number;
  horizon: number;
  modelMode: "automatic" | "manual";
  data: MarketDataset;
  descriptive: DescriptiveStats;
  distribution: DistributionAnalysis;
  trend: TrendAnalysis;
  stationarity: StationarityAnalysis;
  correlation: CorrelationDiagnostics;
  whiteNoiseVerdict: HypothesisTestResult;
  meanModel: MeanModelResult;
  volatility: VolatilityModelResult;
  jumpDiffusion?: {
  selectedModel: string;
  models: { name: string; score: number; params: Record<string, number>; convergence: boolean }[];
  jumpIntensity: number;
  jumpMean: number;
  jumpVolatility: number;
  expectedJumpImpact?: number
  jumpSignificance?: {
  statistic: number;
  pValue: number;
  [key: string]: any;
  };
  [key: string]: any;
  diffusionVol: number;
  kurtosis: number;
  skewness: number;
  recommendation: string;
  parameters: Record<string, number>;
};
  forecast: ForecastResult;
  backtest: BacktestResult;
  events: EventAnalysis;
  risk: RiskMetrics;
  indicators: TechnicalIndicatorSnapshot;
  recommendation: RecommendationResult;
  phases: PipelinePhaseStatus[];
  warnings: string[];
}

export interface AnalyzeRequestOptions {
  ticker: string;
  range?: "1mo" | "3mo" | "6mo" | "1y" | "2y" | "5y" | "10y" | "max";
  horizon?: number;
  modelMode?: "automatic" | "manual";
  manualOrder?: { p: number; d: number; q: number };
}
