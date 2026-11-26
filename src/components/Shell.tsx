"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  Search,
  History,
  Star,
  Settings,
  Compass,
  Loader2,
  Building2,
} from "lucide-react";
import type { SearchResultItem } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/history", label: "History", icon: History },
  { href: "/watchlist", label: "Watchlist", icon: Star },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        const json = await res.json();
        setResults(json.results ?? []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [query]);

  function goToAnalysis(ticker: string) {
    setOpen(false);
    setQuery("");
    router.push(`/analysis?ticker=${encodeURIComponent(ticker)}`);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (results.length > 0) {
      goToAnalysis(results[0].ticker);
    } else if (query.trim()) {
      goToAnalysis(query.trim().toUpperCase());
    }
  }

  return (
    <div className="min-h-screen flex" style={{ background: "var(--bg)" }}>
      <aside className="hidden md:flex flex-col w-60 shrink-0 border-r px-4 py-5" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <div className="flex items-center gap-2.5 px-2 mb-8">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: "var(--accent)" }}>
            <Compass size={18} color="white" />
          </div>
          <div>
            <p className="font-semibold text-sm leading-tight" style={{ color: "var(--text)" }}>Meridian</p>
            <p className="text-[11px] leading-tight" style={{ color: "var(--text-muted)" }}>Quant Research</p>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors"
                style={{
                  background: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent-strong)" : "var(--text-muted)",
                }}
              >
                <Icon size={17} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto pt-6 text-[11px] leading-relaxed px-2" style={{ color: "var(--text-muted)" }}>
          For educational and research purposes only. Not investment advice.
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 border-b px-4 sm:px-6 py-3 flex items-center gap-4" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
          <div className="relative flex-1 max-w-xl" ref={containerRef}>
            <form onSubmit={onSubmit}>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setOpen(true);
                  }}
                  onFocus={() => setOpen(true)}
                  placeholder="Search a company or ticker — e.g. Apple, Reliance Industries, TSLA"
                  className="w-full pl-9 pr-9 py-2.5 rounded-xl text-sm outline-none border"
                  style={{ background: "var(--surface-2)", borderColor: "var(--border)", color: "var(--text)" }}
                />
                {loading && <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin" style={{ color: "var(--text-muted)" }} />}
              </div>
            </form>
            {open && query.trim() && (
              <div className="absolute mt-2 w-full rounded-xl border shadow-xl overflow-hidden animate-fade-in z-30" style={{ background: "var(--surface)", borderColor: "var(--border)" }}>
                {results.length === 0 && !loading && (
                  <div className="px-4 py-3 text-sm" style={{ color: "var(--text-muted)" }}>
                    No matches yet — press Enter to analyze &quot;{query.toUpperCase()}&quot; directly.
                  </div>
                )}
                {results.map((r) => (
                  <button
                    key={r.ticker}
                    onClick={() => goToAnalysis(r.ticker)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:opacity-80 transition-opacity"
                    style={{ borderBottom: "1px solid var(--border)" }}
                  >
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "var(--accent-soft)" }}>
                      <Building2 size={14} style={{ color: "var(--accent-strong)" }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate" style={{ color: "var(--text)" }}>{r.name}</p>
                      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {r.ticker} · {r.exchange} · {r.currency}
                        {r.sector ? ` · ${r.sector}` : ""}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs px-3 py-1.5 rounded-full" style={{ background: "var(--surface-2)", color: "var(--text-muted)" }}>
            Research Platform · Educational Use Only
          </div>
        </header>
        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
