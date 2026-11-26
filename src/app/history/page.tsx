"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trash2, FileText, Download } from "lucide-react";
import { Card, Badge, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/format";

interface HistoryRow {
  id: number;
  ticker: string;
  companyName: string;
  exchange: string | null;
  currency: string;
  forecastHorizon: number;
  meanModel: string | null;
  volatilityModel: string | null;
  recommendationScore: number | null;
  recommendationCategory: string | null;
  modelConfidence: number | null;
  dataQualityScore: number | null;
  createdAt: string;
}

export default function HistoryPage() {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/analyses");
      const json = await res.json();
      setRows(json.analyses ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(id: number) {
    await fetch(`/api/analyses?id=${id}`, { method: "DELETE" });
    setRows((r) => r.filter((row) => row.id !== id));
  }

  const filtered = rows.filter((r) => `${r.ticker} ${r.companyName}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold" style={{ color: "var(--text)" }}>Analysis History</h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>Every completed analysis is saved locally so you can reopen it instantly without recomputation.</p>
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search history…"
          className="px-3.5 py-2 rounded-lg text-sm border outline-none"
          style={{ borderColor: "var(--border)", background: "var(--surface)" }}
        />
      </div>

      {loading ? (
        <Card><p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading…</p></Card>
      ) : filtered.length === 0 ? (
        <Card><EmptyState title="No saved analyses" description="Run an analysis from the search bar and it will appear here automatically." /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filtered.map((r) => (
            <Card key={r.id} className="!p-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <Link href={`/analysis?id=${r.id}`} className="flex-1 min-w-[220px]">
                  <p className="font-semibold text-sm" style={{ color: "var(--text)" }}>{r.companyName} <span style={{ color: "var(--text-muted)" }}>· {r.ticker}</span></p>
                  <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                    {r.meanModel} · {r.volatilityModel} · {r.forecastHorizon}D horizon · {formatDate(r.createdAt)}
                  </p>
                </Link>
                <Badge tone={r.recommendationCategory?.includes("Positive") ? "positive" : r.recommendationCategory?.includes("Negative") ? "negative" : "neutral"}>
                  {r.recommendationCategory ?? "N/A"} {r.recommendationScore ? `· ${r.recommendationScore.toFixed(0)}` : ""}
                </Badge>
                <div className="flex items-center gap-2">
                  <a href={`/api/report/${r.id}`} target="_blank" rel="noreferrer" className="p-2 rounded-lg border" style={{ borderColor: "var(--border)" }} title="Open PDF report">
                    <FileText size={15} />
                  </a>
                  <a href={`/api/export/${r.id}?format=csv`} className="p-2 rounded-lg border" style={{ borderColor: "var(--border)" }} title="Export CSV">
                    <Download size={15} />
                  </a>
                  <button onClick={() => remove(r.id)} className="p-2 rounded-lg border" style={{ borderColor: "var(--border)" }} title="Delete">
                    <Trash2 size={15} style={{ color: "var(--negative)" }} />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
