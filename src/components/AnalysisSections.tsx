"use client";

import type { AnalysisResult } from "@/lib/types";
import { formatCurrency, formatPercent, formatDate, currencySymbol } from "@/lib/format";
import {
  Card,
  SectionTitle,
  StatRow,
  Badge,
  HypothesisTestCard,
  CollapsibleSection,
  DataTable,
  ScoreDial,
  InfoTooltip,
} from "@/components/ui";
import {
  PriceForecastChart,
  VolatilityChart,
  SimpleLineChart,
  LagBarChart,
  HistogramChart,
  BacktestChart,
  downsample,
} from "@/components/charts";
import { CheckCircle2, AlertTriangle, TrendingUp, TrendingDown, Minus } from "lucide-react";

function buildSmaMap(points: { date: string; value: number | null }[]) {
  const map = new Map<string, number | null>();
  for (const p of points) map.set(p.date, p.value);
  return map;
}

export function OverviewSection({ result }: { result: AnalysisResult }) {
  const cur = currencySymbol(result.data.profile.currency);
  const sma50Map = buildSmaMap(result.trend.sma["SMA50"] ?? []);
  const sma200Map = buildSmaMap(result.trend.sma["SMA200"] ?? []);
  const historical = downsample(result.data.bars, 400).map((b) => ({
    date: b.date,
    price: b.adjClose,
    sma50: sma50Map.get(b.date) ?? null,
    sma200: sma200Map.get(b.date) ?? null,
  }));
  const bridge = historical[historical.length - 1];
  const forecastPoints = result.forecast.priceForecast.map((f) => ({ date: f.date, forecast: f.value, lower: f.lower, upper: f.upper }));
  const chartData = [
    ...historical,
    { date: bridge.date, forecast: bridge.price, lower: bridge.price, upper: bridge.price },
    ...forecastPoints,
  ];
  const events = result.events.events.slice(0, 15).map((e) => ({ date: e.date, price: e.price, classification: e.classification }));

  const q = result.data.quote;

  return (
    <div className="space-y-5">
      <SectionTitle
        eyebrow="Phase 1 · What has happened?"
        title="Market Data & Price Overview"
        description="Historical adjusted price with automatically selected trend overlays, the generated forecast, and statistically detected major price events."
      />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <MiniStat label="Current Price" value={formatCurrency(q?.price ?? result.data.bars[result.data.bars.length - 1].adjClose, result.data.profile.currency)} />
        <MiniStat label="Daily Change" value={formatPercent(q?.changePercent ?? 0)} tone={(q?.changePercent ?? 0) >= 0 ? "positive" : "negative"} />
        <MiniStat label="Data Quality" value={`${result.data.quality.score}/100`} />
        <MiniStat label="Observations" value={`${result.data.bars.length} days`} />
      </div>
      <Card>
        <PriceForecastChart data={chartData} currencySymbol={cur} events={events} />
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <p className="text-sm font-semibold mb-2">Company & Provider</p>
          <StatRow label="Exchange" value={result.data.profile.exchange || "—"} />
          <StatRow label="Sector" value={result.data.profile.sector || "—"} />
          <StatRow label="Industry" value={result.data.profile.industry || "—"} />
          <StatRow label="Data Provider" value={result.data.provider} />
          <StatRow label="Downloaded" value={formatDate(result.data.downloadedAt)} />
        </Card>
        <Card>
          <p className="text-sm font-semibold mb-2">Data Quality Report</p>
          <StatRow label="Quality Score" value={`${result.data.quality.score}/100`} />
          <StatRow label="Duplicates Removed" value={result.data.quality.duplicatesRemoved} />
          <StatRow label="Invalid Rows Removed" value={result.data.quality.negativeOrZeroRemoved} />
          <StatRow label="Uses Adjusted Close" value={result.data.quality.usedAdjustedClose ? "Yes" : "No"} />
          {result.data.quality.notes.map((n, i) => (
            <p key={i} className="text-xs mt-2" style={{ color: "var(--text-muted)" }}>• {n}</p>
          ))}
        </Card>
      </div>
    </div>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: string; tone?: "positive" | "negative" }) {
  return (
    <Card padded className="!p-4">
      <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>{label}</p>
      <p className="text-lg font-semibold" style={{ color: tone === "positive" ? "var(--positive)" : tone === "negative" ? "var(--negative)" : "var(--text)" }}>{value}</p>
    </Card>
  );
}

export function DistributionSection({ result }: { result: AnalysisResult }) {
  const d = result.distribution;
  return (
    <div className="space-y-5">
      <SectionTitle
        eyebrow="Phase 2 · Statistical evidence"
        title="Descriptive Statistics & Distribution Analysis"
        description="Financial returns rarely follow a normal distribution. These tests verify that assumption directly rather than assuming it."
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <p className="text-sm font-semibold mb-2">Return Statistics (annualized)</p>
          <StatRow label="Mean Return" value={formatPercent(d.returnStats.annualizedReturn ?? 0)} tooltip="Average daily log return, annualized by multiplying by 252 trading days." />
          <StatRow label="Volatility" value={`${(d.returnStats.annualizedVol ?? 0).toFixed(2)}%`} tooltip="Standard deviation of daily returns, annualized." />
          <StatRow label="Skewness" value={d.returnStats.skewness.toFixed(3)} tooltip="Measures asymmetry. Positive = large gains more common than large losses; negative = the opposite." />
          <StatRow label="Excess Kurtosis" value={d.returnStats.excessKurtosis.toFixed(3)} tooltip="Measures tail thickness relative to a normal distribution. Higher values mean more extreme moves than a normal model predicts." />
          <StatRow label="Min / Max Daily Return" value={`${(d.returnStats.min * 100).toFixed(2)}% / ${(d.returnStats.max * 100).toFixed(2)}%`} />
        </Card>
        <Card>
          <p className="text-sm font-semibold mb-2">Return Histogram</p>
          <HistogramChart bins={d.histogram} />
        </Card>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {d.normalityTests.map((t) => (
          <HypothesisTestCard key={t.name} {...t} />
        ))}
      </div>
      <Card>
        <p className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>{d.interpretation}</p>
      </Card>
    </div>
  );
}

export function TrendSection({ result }: { result: AnalysisResult }) {
  const t = result.trend;
  const rollingVolData = t.rollingVolatility.map((p) => ({ date: p.date, value: p.value }));
  const sharpeData = t.rollingSharpe.map((p) => ({ date: p.date, value: p.value }));
  return (
    <div className="space-y-5">
      <SectionTitle eyebrow="Phase 3 · Trend structure" title="Trend & Rolling Statistics" description={t.interpretation} />
      <div className="flex items-center gap-2">
        <Badge tone={t.currentTrend === "Uptrend" ? "positive" : t.currentTrend === "Downtrend" ? "negative" : "neutral"}>
          {t.currentTrend === "Uptrend" ? <TrendingUp size={12} /> : t.currentTrend === "Downtrend" ? <TrendingDown size={12} /> : <Minus size={12} />} {t.currentTrend}
        </Badge>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <p className="text-sm font-semibold mb-2">Rolling 20-Day Annualized Volatility</p>
          <SimpleLineChart data={rollingVolData} yFormatter={(v) => `${v.toFixed(0)}%`} />
        </Card>
        <Card>
          <p className="text-sm font-semibold mb-2">Rolling 60-Day Sharpe Ratio</p>
          <SimpleLineChart data={sharpeData} color="#6366f1" />
        </Card>
      </div>
    </div>
  );
}

export function StationaritySection({ result }: { result: AnalysisResult }) {
  const s = result.stationarity;
  return (
    <div className="space-y-5">
      <SectionTitle
        eyebrow="Phase 4 · Statistical diagnostics"
        title="Stationarity Analysis"
        description="Classical time-series models require statistically stable (stationary) inputs. The pipeline tests this automatically and transforms the data when required."
      />
      <Card>
        <p className="text-sm font-semibold mb-3">Before / After Transformation</p>
        <DataTable
          columns={["Series", "ADF p-value", "ADF Decision", "KPSS p-value", "KPSS Decision", "Stationary?"]}
          rows={s.phases.map((p) => [
            p.series,
            p.adf.pValue?.toFixed(4) ?? "n/a",
            p.adf.rejectNull ? "Reject H₀ (stationary)" : "Fail to reject H₀",
            p.kpss.pValue?.toFixed(4) ?? "n/a",
            p.kpss.rejectNull ? "Reject H₀ (non-stationary)" : "Fail to reject H₀",
            p.isStationary ? "Yes" : "No",
          ])}
        />
        <p className="text-sm mt-4" style={{ color: "var(--text-muted)" }}>{s.transformationApplied}</p>
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {s.phases.map((p) => (
          <CollapsibleSection key={p.series} title={`${p.series.toUpperCase()} — Detailed Test Output`} subtitle={p.isStationary ? "Stationary" : "Non-stationary"}>
            <div className="space-y-3">
              <HypothesisTestCard {...p.adf} />
              <HypothesisTestCard {...p.kpss} />
            </div>
          </CollapsibleSection>
        ))}
      </div>
    </div>
  );
}

export function CorrelationSection({ result }: { result: AnalysisResult }) {
  const c = result.correlation;
  return (
    <div className="space-y-5">
      <SectionTitle
        eyebrow="Phase 5 · Linear dependence"
        title="Autocorrelation Diagnostics & White Noise Test"
        description={c.interpretation}
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <p className="text-sm font-semibold mb-2">Autocorrelation Function (ACF)</p>
          <LagBarChart data={c.acf} confidenceBand={c.confidenceBand} />
        </Card>
        <Card>
          <p className="text-sm font-semibold mb-2">Partial Autocorrelation (PACF)</p>
          <LagBarChart data={c.pacf} confidenceBand={c.confidenceBand} />
        </Card>
      </div>
      <HypothesisTestCard {...c.ljungBoxRaw} />
    </div>
  );
}

export function MeanModelSection({ result }: { result: AnalysisResult }) {
  const m = result.meanModel;
  const cur = currencySymbol(result.data.profile.currency);
  const fittedData = downsample(m.fittedValues, 400);
  return (
    <div className="space-y-5">
      <SectionTitle
        eyebrow="Phase 6 · Mean model"
        title={`Mean Model Selection — ${m.selectedModel}`}
        description={m.interpretation}
      />
      <Card>
        <p className="text-sm font-semibold mb-3">Top Candidate Models (ranked by BIC)</p>
        <DataTable
          columns={["Order", "AIC", "BIC", "Log-Likelihood", "Converged", "Selected"]}
          rows={m.candidates.map((c) => [c.order ?? c.name, c.aic?.toFixed(1) ?? "—", c.bic?.toFixed(1) ?? "—", c.logLikelihood?.toFixed(1) ?? "—", c.converged ? "Yes" : "No", c.selected ? "✓" : ""])}
        />
      </Card>
      <Card>
        <p className="text-sm font-semibold mb-3">Estimated Coefficients</p>
        <DataTable
          columns={["Parameter", "Estimate", "Std. Error", "z-value", "p-value", "Significant (5%)"]}
          rows={m.coefficients.map((c) => [c.name, c.value.toFixed(5), Number.isFinite(c.stdError) ? c.stdError.toFixed(5) : "n/a", Number.isFinite(c.zValue) ? c.zValue.toFixed(2) : "n/a", Number.isFinite(c.pValue) ? c.pValue.toFixed(4) : "n/a", c.significant ? "Yes" : "No"])}
        />
      </Card>
      <Card>
        <p className="text-sm font-semibold mb-2">Fitted vs Actual (log-price reconstruction)</p>
        <SimpleLineChart data={fittedData.map((f) => ({ date: f.date, value: f.actual }))} color="var(--text)" />
      </Card>
      <CollapsibleSection title="Residual Diagnostics" subtitle="Should resemble white noise if the model is well specified">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-2">
          <HypothesisTestCard {...m.residuals.ljungBox} />
          <HypothesisTestCard {...m.residuals.archLm} />
          <HypothesisTestCard {...m.residuals.jarqueBera} />
          <div>
            <p className="text-sm font-semibold mb-2">Residual Histogram</p>
            <HistogramChart bins={m.residuals.histogram} height={180} />
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
}

export function VolatilitySection({ result }: { result: AnalysisResult }) {
  const v = result.volatility;
  const historical = downsample(v.conditionalVolatility, 400).map((p) => ({ date: p.date, historical: p.value }));
  const bridge = historical[historical.length - 1];
  const forecastPoints = result.forecast.volatilityForecast.map((p) => ({ date: p.date, forecast: p.value }));
  const chartData = [...historical, { date: bridge.date, forecast: bridge.historical }, ...forecastPoints];

  return (
    <div className="space-y-5">
      <SectionTitle
        eyebrow="Phase 7 · Volatility"
        title={`Volatility Model Selection — ${v.selectedModel}`}
        description={v.interpretation}
      />
      <Card>
        <VolatilityChart data={chartData} split={bridge.date} />
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <p className="text-sm font-semibold mb-2">Model Attempts (automatic fallback chain)</p>
          <DataTable
            columns={["Model", "Converged", "AIC", "BIC", "Outcome"]}
            rows={v.attempts.map((a) => [a.model, a.converged ? "Yes" : "No", a.aic?.toFixed(1) ?? "—", a.bic?.toFixed(1) ?? "—", a.reasonRejected ?? "Selected"])}
          />
        </Card>
        <Card>
          <p className="text-sm font-semibold mb-2">Parameters</p>
          {v.parameters.map((p) => (
            <StatRow key={p.name} label={p.name} value={p.value.toFixed(5)} />
          ))}
          <StatRow label="Persistence (α+β)" value={v.persistence?.toFixed(4) ?? "n/a"} tooltip="How slowly volatility shocks decay. Close to 1 = highly persistent volatility clustering." />
          <StatRow label="Half-life of shocks" value={v.halfLifeDays ? `${v.halfLifeDays.toFixed(1)} days` : "n/a"} />
          <StatRow label="Leverage Effect Detected" value={v.leverageDetected ? "Yes" : "No"} />
        </Card>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <HypothesisTestCard {...v.archEffectsTest} />
        <HypothesisTestCard {...v.standardizedResidualTests.archLm} />
      </div>
    </div>
  );
}

export function ForecastSection({ result }: { result: AnalysisResult }) {
  const f = result.forecast;
  const cur = currencySymbol(result.data.profile.currency);
  return (
    <div className="space-y-5">
      <SectionTitle eyebrow="Phase 8 · Forward-looking view" title={`${f.horizonDays}-Day Forecast`} description={f.interpretation} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Bear Case</p>
          <p className="text-lg font-semibold" style={{ color: "var(--negative)" }}>{formatCurrency(f.scenarios.bear, result.data.profile.currency)}</p>
        </Card>
        <Card>
          <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Base Case</p>
          <p className="text-lg font-semibold" style={{ color: "var(--text)" }}>{formatCurrency(f.scenarios.base, result.data.profile.currency)}</p>
        </Card>
        <Card>
          <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Bull Case</p>
          <p className="text-lg font-semibold" style={{ color: "var(--positive)" }}>{formatCurrency(f.scenarios.bull, result.data.profile.currency)}</p>
        </Card>
      </div>
      <Card>
        <p className="text-sm font-semibold mb-3">Forecast Table (sample dates)</p>
        <DataTable
          columns={["Date", "Predicted Price", "Lower Bound", "Upper Bound", "Forecast Volatility"]}
          rows={f.priceForecast
            .filter((_, i) => i % Math.max(1, Math.floor(f.priceForecast.length / 15)) === 0)
            .map((p, i) => [formatDate(p.date), formatCurrency(p.value, result.data.profile.currency), formatCurrency(p.lower, result.data.profile.currency), formatCurrency(p.upper, result.data.profile.currency), `${f.volatilityForecast[Math.min(i * Math.max(1, Math.floor(f.priceForecast.length / 15)), f.volatilityForecast.length - 1)]?.value.toFixed(1) ?? "—"}%`])}
        />
      </Card>
    </div>
  );
}

export function BacktestSection({ result }: { result: AnalysisResult }) {
  const b = result.backtest;
  const cur = currencySymbol(result.data.profile.currency);
  if (b.points.length === 0) {
    return (
      <div className="space-y-5">
        <SectionTitle eyebrow="Phase 9 · Validation" title="Backtesting & Model Validation" description={b.interpretation} />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <SectionTitle eyebrow="Phase 9 · Validation" title="Backtesting & Walk-Forward Validation" description={b.interpretation} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-1 flex flex-col items-center justify-center">
          <ScoreDial score={b.reliabilityScore} label="Forecast Reliability Score" size={140} />
        </Card>
        <Card className="lg:col-span-2">
          <p className="text-sm font-semibold mb-2">Why this score?</p>
          <div className="space-y-1.5">
            {b.reliabilityReasons.positive.map((r, i) => (
              <p key={i} className="text-sm flex items-start gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0" style={{ color: "var(--positive)" }} />{r}</p>
            ))}
            {b.reliabilityReasons.warnings.map((r, i) => (
              <p key={i} className="text-sm flex items-start gap-2"><AlertTriangle size={14} className="mt-0.5 shrink-0" style={{ color: "var(--warning)" }} />{r}</p>
            ))}
          </div>
        </Card>
      </div>
      <Card>
        <p className="text-sm font-semibold mb-2">Actual vs Predicted (out-of-sample walk-forward)</p>
        <BacktestChart points={b.points} currencySymbol={cur} />
      </Card>
      <Card>
        <p className="text-sm font-semibold mb-3">Model Comparison</p>
        <DataTable
          columns={["Model", "RMSE", "MAE", "MAPE", "Directional Accuracy", "95% Coverage", "Type"]}
          rows={b.models.map((m) => [m.name, m.metrics.rmse.toFixed(2), m.metrics.mae.toFixed(2), `${m.metrics.mape.toFixed(1)}%`, `${m.metrics.directionalAccuracy.toFixed(0)}%`, `${m.metrics.coverage95.toFixed(0)}%`, m.isBenchmark ? "Benchmark" : "Selected Model"])}
        />
      </Card>
      {b.rollingRmse.length > 0 && (
        <Card>
          <p className="text-sm font-semibold mb-2">Rolling RMSE</p>
          <SimpleLineChart data={b.rollingRmse} color="#f59e0b" />
        </Card>
      )}
    </div>
  );
}

export function EventsSection({ result }: { result: AnalysisResult }) {
  const e = result.events;
  return (
    <div className="space-y-5">
      <SectionTitle eyebrow="Phase 10 · Explaining the past" title="Major Historical Events & News Context" description={e.interpretation} />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <MiniStat label="Total Events" value={String(e.totalDetected)} />
        <MiniStat label="Positive" value={String(e.positiveCount)} tone="positive" />
        <MiniStat label="Negative" value={String(e.negativeCount)} tone="negative" />
        <MiniStat label="Avg. Severity" value={e.averageSeverity.toFixed(0)} />
      </div>
      <div className="space-y-3">
        {e.events.slice(0, 10).map((ev, i) => (
          <Card key={i} className="!p-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge tone={ev.classification === "Positive Extreme" ? "positive" : "negative"}>{ev.classification}</Badge>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>{formatDate(ev.date)}</span>
                </div>
                <p className="text-sm font-semibold">{formatPercent(ev.returnPct)} move · Severity {ev.severity}/100</p>
                {ev.possibleContext && (
                  <p className="text-xs mt-1 max-w-xl" style={{ color: "var(--text-muted)" }}>{ev.possibleContext}</p>
                )}
              </div>
              <div className="text-right text-xs" style={{ color: "var(--text-muted)" }}>
                <p>Z-score {ev.zScore.toFixed(2)}</p>
                {ev.volumeChangePct !== null && <p>Volume {ev.volumeChangePct > 0 ? "+" : ""}{ev.volumeChangePct.toFixed(0)}%</p>}
              </div>
            </div>
          </Card>
        ))}
      </div>
      {e.news.length > 0 && (
        <Card>
          <p className="text-sm font-semibold mb-3">Related News</p>
          <div className="space-y-3">
            {e.news.slice(0, 8).map((n, i) => (
              <a key={i} href={n.url} target="_blank" rel="noreferrer" className="block p-3 rounded-lg hover:opacity-80" style={{ background: "var(--surface-2)" }}>
                <div className="flex items-center justify-between mb-1">
                  <Badge tone={n.sentiment === "Positive" ? "positive" : n.sentiment === "Negative" ? "negative" : "neutral"}>{n.sentiment}</Badge>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>{formatDate(n.publishedAt)}</span>
                </div>
                <p className="text-sm font-medium">{n.headline}</p>
                <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{n.source}</p>
              </a>
            ))}
          </div>
        </Card>
      )}
      {!e.newsAvailable && (
        <Card>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>No relevant articles were available for this period — event detection continues using price/volume statistics alone.</p>
        </Card>
      )}
    </div>
  );
}

export function RiskSection({ result }: { result: AnalysisResult }) {
  const r = result.risk;
  const ind = result.indicators;
  return (
    <div className="space-y-5">
      <SectionTitle eyebrow="Phase 11 · Risk profile" title="Risk Metrics & Technical Indicators" description={r.interpretation} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <p className="text-sm font-semibold mb-2">Risk Metrics</p>
          <StatRow label="Maximum Drawdown" value={`${r.maxDrawdown.toFixed(1)}%`} tooltip="Largest historical peak-to-trough decline." valueTone="negative" />
          <StatRow label="Value at Risk (95%)" value={`${r.valueAtRisk95.toFixed(2)}%`} tooltip="The daily loss not expected to be exceeded 95% of the time." />
          <StatRow label="Conditional VaR (95%)" value={`${r.conditionalVaR95.toFixed(2)}%`} tooltip="Average loss in the worst 5% of trading days." />
          <StatRow label="Sharpe Ratio" value={r.sharpeRatio.toFixed(2)} tooltip="Annualized risk-adjusted return relative to volatility." />
          <StatRow label="Sortino Ratio" value={r.sortinoRatio.toFixed(2)} tooltip="Like Sharpe, but only penalizes downside volatility." />
          <StatRow label="Calmar Ratio" value={r.calmarRatio.toFixed(2)} tooltip="Annualized return divided by maximum drawdown." />
        </Card>
        <Card>
          <p className="text-sm font-semibold mb-2">Technical Indicators</p>
          <StatRow label="RSI (14)" value={ind.rsi?.toFixed(1) ?? "n/a"} />
          <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>{ind.rsiInterpretation}</p>
          <StatRow label="MACD Histogram" value={ind.macd?.histogram.toFixed(2) ?? "n/a"} />
          <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>{ind.macdInterpretation}</p>
          <StatRow label="Price vs SMA 50" value={ind.priceVsSma50 ?? "n/a"} />
          <StatRow label="Price vs SMA 200" value={ind.priceVsSma200 ?? "n/a"} />
          <StatRow label="Volume Trend" value={ind.volumeTrend} />
        </Card>
      </div>
    </div>
  );
}

export function JumpDiffusionSection({ result }: { result: AnalysisResult }) {
  const jd = result.jumpDiffusion;
  if (!jd) return null;

  const scoreColor = (s: number) =>
    s > 0.7 ? "var(--positive)" : s > 0.45 ? "var(--warning)" : "var(--negative)";

  return (
    <div className="space-y-5">
      <SectionTitle
        eyebrow="Phase 8b · Jump risk"
        title={`Jump Diffusion — ${jd.selectedModel}`}
        description={jd.recommendation}
      />

      {/* Key Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <MiniStat label="Jump Intensity (λ)" value={(jd.jumpIntensity * 100).toFixed(2) + "%"} />
        <MiniStat label="Diffusion Vol (σ)" value={(jd.diffusionVol * Math.sqrt(252) * 100).toFixed(2) + "%"} />
        <MiniStat
          label="Kurtosis"
          tone={jd.kurtosis > 5 ? "negative" : undefined}
          value={jd.kurtosis.toFixed(2)}
        />
        <MiniStat
          label="Skewness"
          tone={jd.skewness < -0.5 ? "negative" : jd.skewness > 0.5 ? "positive" : undefined}
          value={jd.skewness.toFixed(3)}
        />
      </div>

      {/* Model Comparison */}
      <Card>
        <p className="text-sm font-semibold mb-3">Model Comparison</p>
        <DataTable
          columns={["Model", "Score", "Jump Intensity", "Jump Mean", "Diffusion Vol", "Converged", "Selected"]}
          rows={jd.models.map((m) => [
            m.name,
            (m.score * 100).toFixed(1) + "%",
            m.params.lambda?.toFixed(4) ?? "—",
            m.params.muJ?.toFixed(4) ?? (m.params.theta?.toFixed(4) ?? "—"),
            m.params.sigma?.toFixed(4) ?? "—",
            m.convergence ? "Yes" : "No",
            m.name === jd.selectedModel ? "✓" : "",
          ])}
        />
      </Card>

      {/* Selected Model Parameters */}
      <Card>
        <p className="text-sm font-semibold mb-2">
          {jd.selectedModel} — Parameters
        </p>
        {Object.entries(jd.parameters).map(([k, v]) => (
          <StatRow key={k} label={k} value={typeof v === "number" ? v.toFixed(6) : String(v)} />
        ))}
      </Card>

      {/* Model Score Bars */}
      <Card>
        <p className="text-sm font-semibold mb-3">Model Fit Scores</p>
        {jd.models.map((m) => (
          <div key={m.name} className="mb-3">
            <div className="flex justify-between text-xs mb-1">
              <span style={{ color: "var(--text-muted)" }}>{m.name}</span>
              <span className="font-semibold" style={{ color: scoreColor(m.score) }}>
                {(m.score * 100).toFixed(1)}%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full" style={{ background: "var(--surface-2)" }}>
              <div
                className="h-full rounded-full"
                style={{ width: `${m.score * 100}%`, background: scoreColor(m.score) }}
              />
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

export function RecommendationSection({ result }: { result: AnalysisResult }) {
  const rec = result.recommendation;
  const tone = rec.category.includes("Positive") ? "positive" : rec.category.includes("Negative") ? "negative" : "neutral";
  return (
    <div className="space-y-5">
      <SectionTitle eyebrow="Phase 12 · Synthesis" title="Recommendation & Decision Support" description="A transparent, multi-factor analytical conclusion — not a black-box trading signal." />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="flex flex-col items-center justify-center">
          <ScoreDial score={rec.score} label="Analytical Score" size={140} />
          <Badge tone={tone}>{rec.category}</Badge>
        </Card>
        <Card className="lg:col-span-2">
          <p className="text-sm font-semibold mb-2">Score Composition</p>
          {rec.components.map((c) => (
            <div key={c.name} className="mb-2">
              <div className="flex justify-between text-xs mb-1">
                <span style={{ color: "var(--text-muted)" }}>{c.name} ({(c.weight * 100).toFixed(0)}%)</span>
                <span className="font-semibold">{c.score.toFixed(0)}/100</span>
              </div>
              <div className="w-full h-1.5 rounded-full" style={{ background: "var(--surface-2)" }}>
                <div className="h-full rounded-full" style={{ width: `${c.score}%`, background: "var(--accent)" }} />
              </div>
            </div>
          ))}
        </Card>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <p className="text-sm font-semibold mb-2">Positive Factors</p>
          {rec.positiveFactors.map((f, i) => (
            <p key={i} className="text-sm flex items-start gap-2 mb-1.5"><CheckCircle2 size={14} className="mt-0.5 shrink-0" style={{ color: "var(--positive)" }} />{f}</p>
          ))}
        </Card>
        <Card>
          <p className="text-sm font-semibold mb-2">Risk Factors</p>
          {rec.riskFactors.map((f, i) => (
            <p key={i} className="text-sm flex items-start gap-2 mb-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" style={{ color: "var(--warning)" }} />{f}</p>
          ))}
        </Card>
      </div>
      <Card>
        <p className="text-sm font-semibold mb-3">Investment Horizon Breakdown</p>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Short Term (1-30d)</p>
            <p className="text-lg font-semibold">{rec.investmentHorizons.shortTerm.score}</p>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>{rec.investmentHorizons.shortTerm.category}</p>
          </div>
          <div>
            <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Medium Term (1-6mo)</p>
            <p className="text-lg font-semibold">{rec.investmentHorizons.mediumTerm.score}</p>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>{rec.investmentHorizons.mediumTerm.category}</p>
          </div>
          <div>
            <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Long Term (6-12mo)</p>
            <p className="text-lg font-semibold">{rec.investmentHorizons.longTerm.score}</p>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>{rec.investmentHorizons.longTerm.category}</p>
          </div>
        </div>
      </Card>
      <Card>
        <p className="text-sm font-semibold mb-2">Key Risks</p>
        {rec.risks.map((r, i) => (
          <p key={i} className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>{i + 1}. {r}</p>
        ))}
        <p className="text-xs mt-3 pt-3 border-t" style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}>{rec.disclaimer}</p>
      </Card>
    </div>
  );
}