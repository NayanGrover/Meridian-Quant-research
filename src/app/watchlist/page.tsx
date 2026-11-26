"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trash2, Plus, Star } from "lucide-react";
import { Card, EmptyState } from "@/components/ui";

interface WatchlistRow {
  id: number;
  ticker: string;
  companyName: string;
  exchange: string | null;
  currency: string | null;
  groupName: string;
}

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchlistRow[]>([]);
  const [ticker, setTicker] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/watchlist");
      const json = await res.json();
      setItems(json.items ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function add() {
    if (!ticker.trim()) return;
    await fetch("/api/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticker: ticker.trim().toUpperCase(), companyName: ticker.trim().toUpperCase() }),
    });
    setTicker("");
    load();
  }

  async function remove(id: number) {
    await fetch(`/api/watchlist?id=${id}`, { method: "DELETE" });
    setItems((it) => it.filter((i) => i.id !== id));
  }

  const groups = Array.from(new Set(items.map((i) => i.groupName)));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div>
        <h1 className="text-2xl font-semibold flex items-center gap-2" style={{ color: "var(--text)" }}>
          <Star size={20} style={{ color: "var(--accent)" }} /> Watchlist
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>Save companies you follow regularly for one-click access to a fresh analysis.</p>
      </div>

      <Card className="!p-4">
        <div className="flex gap-2">
          <input
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
            placeholder="Add a ticker, e.g. AAPL or RELIANCE.NS"
            className="flex-1 px-3.5 py-2 rounded-lg text-sm border outline-none"
            style={{ borderColor: "var(--border)", background: "var(--surface)" }}
          />
          <button onClick={add} className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ background: "var(--accent)" }}>
            <Plus size={15} /> Add
          </button>
        </div>
      </Card>

      {loading ? (
        <Card><p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading…</p></Card>
      ) : items.length === 0 ? (
        <Card><EmptyState title="Your watchlist is empty" description="Add a ticker above to track it here." /></Card>
      ) : (
        groups.map((g) => (
          <div key={g}>
            <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--text-muted)" }}>{g}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {items
                .filter((i) => i.groupName === g)
                .map((i) => (
                  <Card key={i.id} className="!p-4 flex items-center justify-between">
                    <Link href={`/analysis?ticker=${encodeURIComponent(i.ticker)}`} className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{i.companyName}</p>
                      <p className="text-xs" style={{ color: "var(--text-muted)" }}>{i.ticker}{i.exchange ? ` · ${i.exchange}` : ""}</p>
                    </Link>
                    <button onClick={() => remove(i.id)} className="p-2 rounded-lg border shrink-0" style={{ borderColor: "var(--border)" }}>
                      <Trash2 size={14} style={{ color: "var(--negative)" }} />
                    </button>
                  </Card>
                ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
