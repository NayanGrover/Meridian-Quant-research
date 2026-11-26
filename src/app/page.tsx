import Link from "next/link";
import { ArrowRight, LineChart, Activity, ShieldCheck, Newspaper, Gauge, FileText } from "lucide-react";
import { listAnalyses } from "@/lib/db-queries";
import { formatDate } from "@/lib/format";
import { DisclaimerBanner, Badge, Card } from "@/components/ui";

export const dynamic = "force-dynamic";


const QUICK_TICKERS = [
  { ticker: "AAPL", name: "Apple Inc." },
  { ticker: "MSFT", name: "Microsoft" },
  { ticker: "NVDA", name: "NVIDIA" },
  { ticker: "TSLA", name: "Tesla" },
  { ticker: "RELIANCE.NS", name: "Reliance Industries" },
  { ticker: "TCS.NS", name: "Tata Consultancy" },
  { ticker: "^GSPC", name: "S&P 500" },
  { ticker: "^NSEI", name: "NIFTY 50" },
];

const PIPELINE_STEPS = [
  { icon: LineChart, title: "Data & Diagnostics", desc: "Download, clean, and statistically diagnose the price series — stationarity, distribution and correlation structure." },
  { icon: Activity, title: "Forecast & Volatility", desc: "Automatic ARIMA search paired with GARCH-family volatility modelling, with graceful fallbacks when assumptions fail." },
  { icon: Gauge, title: "Backtesting", desc: "Walk-forward validation against naive benchmarks, with a transparent forecast reliability score." },
  { icon: Newspaper, title: "Events & News", desc: "Statistically unusual price moves are automatically cross-referenced with historical news context." },
  { icon: ShieldCheck, title: "Recommendation", desc: "A transparent, multi-factor analytical score — never a black-box buy/sell signal." },
  { icon: FileText, title: "Reporting", desc: "Export a fully-formatted quantitative research PDF, CSV, or JSON in one click." },
];

export default async function HomePage() {
  let recent: Awaited<ReturnType<typeof listAnalyses>> = [];
  try {
    recent = await listAnalyses(6);
  } catch {
    recent = [];
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <section className="text-center max-w-3xl mx-auto pt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] mb-3" style={{ color: "var(--accent-strong)" }}>Statistical Market Research Platform</p>
        <h1 className="text-3xl sm:text-4xl font-semibold leading-tight mb-4" style={{ color: "var(--text)" }}>
          Understand what happened, why it happened, and what the evidence suggests comes next.
        </h1>
        <p className="text-base" style={{ color: "var(--text-muted)" }}>
          Search any listed company, ETF, or index to run a full quantitative pipeline: diagnostics, ARIMA forecasting,
          GARCH-family volatility modelling, walk-forward backtesting, event detection, and an explainable recommendation —
          all in one guided research workflow.
        </p>
        <div className="flex flex-wrap justify-center gap-2 mt-6">
          {QUICK_TICKERS.map((q) => (
            <Link
              key={q.ticker}
              href={`/analysis?ticker=${encodeURIComponent(q.ticker)}`}
              className="px-3.5 py-2 rounded-full text-sm font-medium border transition-colors hover:opacity-80"
              style={{ borderColor: "var(--border)", background: "var(--surface)", color: "var(--text)" }}
            >
              {q.name} <span style={{ color: "var(--text-muted)" }}>· {q.ticker}</span>
            </Link>
          ))}
        </div>
      </section>

      <DisclaimerBanner />

      <section>
        <h2 className="text-lg font-semibold mb-4" style={{ color: "var(--text)" }}>How the analysis pipeline works</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {PIPELINE_STEPS.map((step) => (
            <Card key={step.title}>
              <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-3" style={{ background: "var(--accent-soft)" }}>
                <step.icon size={17} style={{ color: "var(--accent-strong)" }} />
              </div>
              <p className="font-semibold text-sm mb-1" style={{ color: "var(--text)" }}>{step.title}</p>
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>{step.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold" style={{ color: "var(--text)" }}>Recent analyses</h2>
          <Link href="/history" className="text-sm font-medium flex items-center gap-1" style={{ color: "var(--accent-strong)" }}>
            View all <ArrowRight size={14} />
          </Link>
        </div>
        {recent.length === 0 ? (
          <Card>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              No analyses yet. Search for a company above to run your first complete quantitative research pipeline.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recent.map((a) => (
              <Link key={a.id} href={`/analysis?id=${a.id}`}>
                <Card className="h-full hover:shadow-lg transition-shadow">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-semibold text-sm" style={{ color: "var(--text)" }}>{a.companyName}</p>
                      <p className="text-xs" style={{ color: "var(--text-muted)" }}>{a.ticker} · {a.exchange}</p>
                    </div>
                    <Badge tone={a.recommendationCategory?.includes("Positive") ? "positive" : a.recommendationCategory?.includes("Negative") ? "negative" : "neutral"}>
                      {a.recommendationCategory ?? "N/A"}
                    </Badge>
                  </div>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {a.meanModel} · {a.volatilityModel}
                  </p>
                  <p className="text-xs mt-2" style={{ color: "var(--text-muted)" }}>{formatDate(a.createdAt.toString())}</p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
