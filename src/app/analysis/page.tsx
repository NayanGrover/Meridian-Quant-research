"use client";
import { downloadReport } from "@/lib/pdf-report";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  LayoutGrid,
  ListChecks,
  Download,
  FileText,
  FileJson,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCcw,
  Plus,
} from "lucide-react";
import type { AnalysisResult, PipelinePhaseStatus } from "@/lib/types";
import { formatCurrency, formatPercent } from "@/lib/format";
import { Card, Badge, ProgressBar, DisclaimerBanner, StatusIcon, EmptyState } from "@/components/ui";
import {
  OverviewSection,
  DistributionSection,
  TrendSection,
  StationaritySection,
  CorrelationSection,
  MeanModelSection,
  VolatilitySection,
  ForecastSection,
  BacktestSection,
  EventsSection,
  RiskSection,
  RecommendationSection,
} from "@/components/AnalysisSections";

const PHASE_LABELS = [
  "Data Acquisition",
  "Validation & Cleaning",
  "Descriptive Statistics",
  "Trend Analysis",
  "Stationarity Testing",
  "Correlation Diagnostics",
  "Mean Model Selection",
  "Volatility Modelling",
  "Forecast Generation",
  "Backtesting",
  "Event Detection",
  "Risk & Indicators",
  "Recommendation Engine",
];

const SECTIONS: { key: string; label: string; render: (r: AnalysisResult) => React.ReactNode }[] = [
  { key: "download", label: "Overview", render: (r) => <OverviewSection result={r} /> },
  { key: "distribution", label: "Distribution", render: (r) => <DistributionSection result={r} /> },
  { key: "trend", label: "Trend", render: (r) => <TrendSection result={r} /> },
  { key: "stationarity", label: "Stationarity", render: (r) => <StationaritySection result={r} /> },
  { key: "correlation", label: "Correlation", render: (r) => <CorrelationSection result={r} /> },
  { key: "mean_model", label: "Mean Model", render: (r) => <MeanModelSection result={r} /> },
  { key: "volatility", label: "Volatility", render: (r) => <VolatilitySection result={r} /> },
  { key: "forecast", label: "Forecast", render: (r) => <ForecastSection result={r} /> },
  { key: "backtest", label: "Backtesting", render: (r) => <BacktestSection result={r} /> },
  { key: "events", label: "Events & News", render: (r) => <EventsSection result={r} /> },
  { key: "risk", label: "Risk", render: (r) => <RiskSection result={r} /> },
  { key: "recommendation", label: "Recommendation", render: (r) => <RecommendationSection result={r} /> },
];

function LoadingView({ progressIndex }: { progressIndex: number }) {
  const pct = Math.min(96, ((progressIndex + 1) / PHASE_LABELS.length) * 100);

  return (
    <div className="max-w-2xl mx-auto px-6 py-24">
      <Card>
        <div className="flex items-center gap-3 mb-4">
          <Loader2 className="animate-spin" size={20} style={{ color: "var(--accent)" }} />
          <p className="font-semibold">Running the full quantitative analysis pipeline…</p>
        </div>
        <ProgressBar value={pct} />
        <p className="text-sm mt-3" style={{ color: "var(--text-muted)" }}>
          Current step: <strong style={{ color: "var(--text)" }}>{PHASE_LABELS[Math.min(progressIndex, PHASE_LABELS.length - 1)]}</strong>
        </p>
        <div className="mt-5 space-y-1.5">
          {PHASE_LABELS.map((label, i) => (
            <div key={label} className="flex items-center gap-2 text-xs">
              {i < progressIndex ? (
                <span style={{ color: "var(--positive)" }}>✓</span>
              ) : i === progressIndex ? (
                <Loader2 className="animate-spin" size={11} style={{ color: "var(--accent)" }} />
              ) : (
                <span style={{ color: "var(--border)" }}>○</span>
              )}
              <span style={{ color: i <= progressIndex ? "var(--text)" : "var(--text-muted)" }}>{label}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="max-w-xl mx-auto px-6 py-24 text-center">
      <Card>
        <p className="font-semibold mb-2">We couldn&apos;t complete this analysis</p>
        <p className="text-sm mb-5" style={{ color: "var(--text-muted)" }}>{message}</p>
        <button onClick={onRetry} className="px-4 py-2 rounded-lg text-sm font-medium text-white inline-flex items-center gap-2" style={{ background: "var(--accent)" }}>
          <RefreshCcw size={14} /> Try Again
        </button>
      </Card>
    </div>
  );
}

function PhaseBadge({ phase }: { phase: PipelinePhaseStatus }) {
  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs shrink-0" style={{ background: "var(--surface-2)" }} title={phase.message}>
      <StatusIcon status={phase.status} />
      <span style={{ color: "var(--text)" }}>{phase.label}</span>
    </div>
  );
}

function AnalysisContent() {
  const params = useSearchParams();
  const router = useRouter();
  const ticker = params.get("ticker");
  const id = params.get("id");

  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progressIndex, setProgressIndex] = useState(0);
  const [mode, setMode] = useState<"guided" | "dashboard">("guided");
  const [activeIndex, setActiveIndex] = useState(0);
  const [horizon, setHorizon] = useState(30);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  const generateReport = async () => {
    if (!result) return;

    setIsGeneratingReport(true);
    try {
      await downloadReport(result);
    } catch (err) {
      console.error("Report generation error:", err);
      alert("Unable to generate report. Please try again.");
    } finally {
      setIsGeneratingReport(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    async function run() {
      setLoading(true);
      setError(null);
      setResult(null);
      setActiveIndex(0);
      setProgressIndex(0);

      interval = setInterval(() => {
        setProgressIndex((p) => (p < PHASE_LABELS.length - 1 ? p + 1 : p));
      }, 650);

      try {
        let json: AnalysisResult & { error?: string };
        if (id) {
          const res = await fetch(`/api/analyses/${id}`);
          json = await res.json();
        } else if (ticker) {
          const res = await fetch("/api/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ticker, horizon }),
          });
          json = await res.json();
        } else {
          if (!cancelled) {
            setLoading(false);
            setError("No ticker or analysis id was provided.");
          }
          return;
        }
        if (!cancelled) {
          if (json.error) {
            setError(json.error);
          } else {
            setResult(json);
            setHorizon(json.horizon ?? 30);
          }
        }
      } catch {
        if (!cancelled) setError("A network error occurred while running the analysis. Please check your connection and try again.");
      } finally {
        if (interval) clearInterval(interval);
        if (!cancelled) setLoading(false);
      }
    }

    run();
    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker, id]);

  const phaseByKey = useMemo(() => {
    const map = new Map<string, PipelinePhaseStatus>();
    result?.phases.forEach((p) => map.set(p.key, p));
    return map;
  }, [result]);

  if (loading) return <LoadingView progressIndex={progressIndex} />;
  if (error) return <ErrorView message={error} onRetry={() => router.refresh()} />;
  if (!result) return <EmptyState title="No analysis loaded" description="Search for a company from the top bar to begin." />;

  const currency = result.data.profile.currency;
  const q = result.data.quote;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-semibold" style={{ color: "var(--text)" }}>{result.data.profile.name}</h1>
            <Badge tone="accent">{result.ticker}</Badge>
            {result.data.isSimulated && <Badge tone="warning">Simulated Data</Badge>}
          </div>
          <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
            {result.data.profile.exchange} · {currency} · {result.data.bars.length} trading days analysed in {(result.runtimeMs / 1000).toFixed(1)}s
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setMode(mode === "guided" ? "dashboard" : "guided")}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border"
            style={{ borderColor: "var(--border)", color: "var(--text)" }}
          >
            {mode === "guided" ? <LayoutGrid size={15} /> : <ListChecks size={15} />}
            {mode === "guided" ? "Dashboard Mode" : "Guided Mode"}
          </button>
          { (
            <>
              <button
                onClick={generateReport}
                disabled={isGeneratingReport}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
                style={{ background: "var(--accent)" }}
              >
                {isGeneratingReport ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <FileText size={15} />
                    Download Report
                  </>
                )}
              </button>
              <a href={`/api/export/${result.id}?format=csv`} className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border" style={{ borderColor: "var(--border)", color: "var(--text)" }}>
                <Download size={15} /> CSV
              </a>
              <a href={`/api/export/${result.id}?format=json`} className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border" style={{ borderColor: "var(--border)", color: "var(--text)" }}>
                <FileJson size={15} /> JSON
              </a>
            </>
          )}
        </div>
      </div>

      <DisclaimerBanner compact />

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card padded className="!p-4">
          <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Current Price</p>
          <p className="text-base font-semibold">{formatCurrency(q?.price ?? 0, currency)}</p>
        </Card>
        <Card padded className="!p-4">
          <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Daily Change</p>
          <p className="text-base font-semibold" style={{ color: (q?.changePercent ?? 0) >= 0 ? "var(--positive)" : "var(--negative)" }}>{formatPercent(q?.changePercent ?? 0)}</p>
        </Card>
        <Card padded className="!p-4">
          <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>{result.horizon}D Forecast</p>
          <p className="text-base font-semibold" style={{ color: result.forecast.direction === "Positive" ? "var(--positive)" : result.forecast.direction === "Negative" ? "var(--negative)" : "var(--text)" }}>
            {formatPercent(result.forecast.expectedReturnPct)}
          </p>
        </Card>
        <Card padded className="!p-4">
          <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Forecast Vol.</p>
          <p className="text-base font-semibold">{(result.forecast.volatilityForecast.reduce((a, v) => a + v.value, 0) / Math.max(1, result.forecast.volatilityForecast.length)).toFixed(1)}%</p>
        </Card>
        <Card padded className="!p-4">
          <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Recommendation</p>
          <p className="text-base font-semibold">{result.recommendation.category}</p>
        </Card>
        <Card padded className="!p-4">
          <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>Model Confidence</p>
          <p className="text-base font-semibold">{result.recommendation.confidence}/100</p>
        </Card>
      </div>

      {/* Pipeline progress strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {result.phases.map((p) => (
          <PhaseBadge key={p.key} phase={p} />
        ))}
      </div>

      {result.warnings.length > 0 && (
        <Card className="!p-4" style={{ borderColor: "var(--warning)" }}>
          <p className="text-xs font-semibold mb-1" style={{ color: "var(--warning)" }}>Pipeline Notices</p>
          {result.warnings.map((w, i) => (
            <p key={i} className="text-xs" style={{ color: "var(--text-muted)" }}>• {w}</p>
          ))}
        </Card>
      )}

      {/* Content */}
      {mode === "guided" ? (
        <div className="space-y-5">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {SECTIONS.map((s, i) => (
              <button
                key={s.key}
                onClick={() => setActiveIndex(i)}
                className="px-3 py-1.5 rounded-full text-xs font-medium shrink-0 border"
                style={{
                  background: i === activeIndex ? "var(--accent)" : "transparent",
                  color: i === activeIndex ? "white" : "var(--text-muted)",
                  borderColor: i === activeIndex ? "var(--accent)" : "var(--border)",
                }}
              >
                {i + 1}. {s.label}
              </button>
            ))}
          </div>
          <div className="animate-fade-in">{SECTIONS[activeIndex].render(result)}</div>
          <div className="flex items-center justify-between pt-2">
            <button
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border disabled:opacity-40"
              style={{ borderColor: "var(--border)" }}
            >
              <ChevronLeft size={15} /> Previous
            </button>
            <button
              disabled={activeIndex === SECTIONS.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(SECTIONS.length - 1, i + 1))}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-40"
              style={{ background: "var(--accent)" }}
            >
              Next <ChevronRight size={15} />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {SECTIONS.map((s) => (
            <div key={s.key}>{s.render(result)}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AnalysisPage() {
  return (
    <Suspense fallback={<LoadingView progressIndex={0} />}>
      <AnalysisContent />
    </Suspense>
  );
}
