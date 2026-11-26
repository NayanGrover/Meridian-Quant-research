"use client";

import { ReactNode, useState, CSSProperties } from "react";
import { HelpCircle, ChevronDown, AlertTriangle, Info, CheckCircle2, XCircle } from "lucide-react";

export function Card({
  children,
  className = "",
  padded = true,
  style,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div className={`surface rounded-2xl ${padded ? "p-5 sm:p-6" : ""} ${className}`} style={{ background: "var(--surface)", borderColor: "var(--border)", ...style }}>
      {children}
    </div>
  );
}

export function SectionTitle({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return (
    <div className="mb-5">
      {eyebrow && <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: "var(--accent-strong)" }}>{eyebrow}</p>}
      <h2 className="text-xl font-semibold" style={{ color: "var(--text)" }}>{title}</h2>
      {description && <p className="text-sm mt-1.5 max-w-3xl" style={{ color: "var(--text-muted)" }}>{description}</p>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "positive" | "negative" | "neutral" | "warning" | "accent" }) {
  const colors: Record<string, { bg: string; fg: string }> = {
    positive: { bg: "rgba(22,163,74,0.12)", fg: "var(--positive)" },
    negative: { bg: "rgba(220,38,38,0.12)", fg: "var(--negative)" },
    warning: { bg: "rgba(217,119,6,0.12)", fg: "var(--warning)" },
    accent: { bg: "var(--accent-soft)", fg: "var(--accent-strong)" },
    neutral: { bg: "var(--surface-2)", fg: "var(--text-muted)" },
  };
  const c = colors[tone];
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: c.bg, color: c.fg }}>
      {children}
    </span>
  );
}

export function InfoTooltip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center align-middle ml-1">
      <button
        type="button"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex"
        aria-label="More information"
      >
        <HelpCircle size={13} style={{ color: "var(--text-muted)" }} />
      </button>
      {open && (
        <span
          className="absolute z-30 left-1/2 -translate-x-1/2 bottom-5 w-56 rounded-lg p-2.5 text-xs shadow-lg animate-fade-in"
          style={{ background: "var(--text)", color: "var(--surface)" }}
        >
          {text}
        </span>
      )}
    </span>
  );
}

export function CollapsibleSection({ title, children, defaultOpen = false, subtitle }: { title: string; children: ReactNode; defaultOpen?: boolean; subtitle?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border" style={{ borderColor: "var(--border)" }}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 text-left"
      >
        <div>
          <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>{title}</p>
          {subtitle && <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{subtitle}</p>}
        </div>
        <ChevronDown size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} style={{ color: "var(--text-muted)" }} />
      </button>
      {open && <div className="px-4 pb-4 animate-fade-in">{children}</div>}
    </div>
  );
}

export function StatRow({ label, value, tooltip, valueTone }: { label: string; value: ReactNode; tooltip?: string; valueTone?: "positive" | "negative" | "neutral" }) {
  const toneColor = valueTone === "positive" ? "var(--positive)" : valueTone === "negative" ? "var(--negative)" : "var(--text)";
  return (
    <div className="flex items-center justify-between py-2 border-b last:border-0" style={{ borderColor: "var(--border)" }}>
      <span className="text-sm flex items-center" style={{ color: "var(--text-muted)" }}>
        {label}
        {tooltip && <InfoTooltip text={tooltip} />}
      </span>
      <span className="text-sm font-semibold" style={{ color: toneColor }}>{value}</span>
    </div>
  );
}

export function HypothesisTestCard({
  name,
  statistic,
  pValue,
  nullHypothesis,
  altHypothesis,
  decision,
  rejectNull,
  explanation,
  interpretation,
}: {
  name: string;
  statistic: number;
  pValue: number | null;
  nullHypothesis: string;
  altHypothesis: string;
  decision: string;
  rejectNull: boolean;
  explanation: string;
  interpretation: string;
}) {
  return (
    <div className="rounded-xl p-4" style={{ background: "var(--surface-2)" }}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-semibold">{name}</p>
        <Badge tone={rejectNull ? "accent" : "neutral"}>{decision}</Badge>
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>{explanation}</p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mb-3">
        <span style={{ color: "var(--text-muted)" }}>Statistic</span>
        <span className="text-right font-mono font-semibold">{Number.isFinite(statistic) ? statistic.toFixed(4) : "n/a"}</span>
        <span style={{ color: "var(--text-muted)" }}>p-value</span>
        <span className="text-right font-mono font-semibold">{pValue !== null ? pValue.toFixed(4) : "n/a"}</span>
        <span style={{ color: "var(--text-muted)" }}>H₀</span>
        <span className="text-right">{nullHypothesis}</span>
        <span style={{ color: "var(--text-muted)" }}>H₁</span>
        <span className="text-right">{altHypothesis}</span>
      </div>
      <p className="text-xs rounded-lg p-2.5" style={{ background: "var(--accent-soft)", color: "var(--accent-strong)" }}>{interpretation}</p>
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: "var(--surface-2)" }}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: "var(--accent)" }} />
    </div>
  );
}

export function DisclaimerBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`rounded-xl border flex items-start gap-2.5 ${compact ? "p-3" : "p-4"}`}
      style={{ borderColor: "rgba(217,119,6,0.35)", background: "rgba(217,119,6,0.08)" }}
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0" style={{ color: "var(--warning)" }} />
      <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
        <strong style={{ color: "var(--text)" }}>For educational and research purposes only.</strong> This software is not a SEBI-registered
        investment advisor. Nothing shown constitutes financial, investment, legal, or tax advice. Forecasts are statistical estimates based on
        historical data and are not guarantees of future performance. You are solely responsible for your investment decisions.
      </p>
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6">
      <Info size={28} style={{ color: "var(--text-muted)" }} className="mb-3" />
      <p className="font-semibold mb-1">{title}</p>
      <p className="text-sm max-w-md" style={{ color: "var(--text-muted)" }}>{description}</p>
    </div>
  );
}

export function StatusIcon({ status }: { status: "success" | "warning" | "failure" | "skipped" }) {
  if (status === "success") return <CheckCircle2 size={15} style={{ color: "var(--positive)" }} />;
  if (status === "warning") return <AlertTriangle size={15} style={{ color: "var(--warning)" }} />;
  if (status === "failure") return <XCircle size={15} style={{ color: "var(--negative)" }} />;
  return <Info size={15} style={{ color: "var(--text-muted)" }} />;
}

export function DataTable({ columns, rows }: { columns: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border" style={{ borderColor: "var(--border)" }}>
      <table className="w-full text-sm">
        <thead>
          <tr style={{ background: "var(--surface-2)" }}>
            {columns.map((c) => (
              <th key={c} className="text-left font-semibold px-3 py-2.5 text-xs uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t" style={{ borderColor: "var(--border)" }}>
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2.5 text-sm">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ScoreDial({ score, label, size = 96 }: { score: number; label: string; size?: number }) {
  const color = score >= 61 ? "var(--positive)" : score >= 41 ? "var(--warning)" : "var(--negative)";
  const circumference = 2 * Math.PI * 42;
  const offset = circumference * (1 - score / 100);
  return (
    <div className="flex flex-col items-center" style={{ width: size }}>
      <svg width={size} height={size} viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="42" fill="none" stroke="var(--border)" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 50 50)"
        />
        <text x="50" y="53" textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--text)">
          {Math.round(score)}
        </text>
      </svg>
      <p className="text-xs mt-1 text-center" style={{ color: "var(--text-muted)" }}>{label}</p>
    </div>
  );
}
