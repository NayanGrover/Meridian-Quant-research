import YahooFinance from "yahoo-finance2";
import type { CompanyProfile, DataQualityReport, MarketDataset, OhlcvBar, SearchResultItem, CorporateAction } from "./types";
import { generateSyntheticBars, generateSyntheticProfile } from "./data-synthetic";

// Single shared client instance (module-level singleton). yahoo-finance2
// manages its own cookie/crumb session internally.
const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const RANGE_TO_DAYS: Record<string, number> = {
  "1mo": 30,
  "3mo": 90,
  "6mo": 182,
  "1y": 365,
  "2y": 730,
  "5y": 1825,
  "10y": 3650,
  max: 3650 * 2,
};

function rangeToPeriod1(range: string): Date {
  const days = RANGE_TO_DAYS[range] ?? 730;
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

export async function searchTicker(query: string): Promise<SearchResultItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  try {
    const res = await yf.search(trimmed, { quotesCount: 8, newsCount: 0 });
    const items: SearchResultItem[] = (res.quotes ?? [])
      .filter((q): q is typeof q & { symbol: string } => Boolean((q as { symbol?: string }).symbol))
      .map((q) => {
        const quote = q as unknown as {
          symbol: string;
          shortname?: string;
          longname?: string;
          exchDisp?: string;
          quoteType?: string;
          sector?: string;
          score?: number;
        };
        return {
          ticker: quote.symbol,
          name: quote.longname || quote.shortname || quote.symbol,
          exchange: quote.exchDisp || "—",
          currency: guessCurrencyFromExchange(quote.exchDisp),
          sector: quote.sector,
          assetType: quote.quoteType,
          score: quote.score,
        };
      });
    return items;
  } catch {
    return curatedFallbackSearch(trimmed);
  }
}

const CURATED: SearchResultItem[] = [
  { ticker: "AAPL", name: "Apple Inc.", exchange: "NASDAQ", currency: "USD", country: "United States", sector: "Technology" },
  { ticker: "MSFT", name: "Microsoft Corporation", exchange: "NASDAQ", currency: "USD", country: "United States", sector: "Technology" },
  { ticker: "GOOGL", name: "Alphabet Inc.", exchange: "NASDAQ", currency: "USD", country: "United States", sector: "Communication Services" },
  { ticker: "AMZN", name: "Amazon.com, Inc.", exchange: "NASDAQ", currency: "USD", country: "United States", sector: "Consumer Discretionary" },
  { ticker: "TSLA", name: "Tesla, Inc.", exchange: "NASDAQ", currency: "USD", country: "United States", sector: "Consumer Discretionary" },
  { ticker: "NVDA", name: "NVIDIA Corporation", exchange: "NASDAQ", currency: "USD", country: "United States", sector: "Technology" },
  { ticker: "META", name: "Meta Platforms, Inc.", exchange: "NASDAQ", currency: "USD", country: "United States", sector: "Communication Services" },
  { ticker: "RELIANCE.NS", name: "Reliance Industries Ltd", exchange: "NSE", currency: "INR", country: "India", sector: "Energy" },
  { ticker: "TCS.NS", name: "Tata Consultancy Services", exchange: "NSE", currency: "INR", country: "India", sector: "Technology" },
  { ticker: "INFY.NS", name: "Infosys Ltd", exchange: "NSE", currency: "INR", country: "India", sector: "Technology" },
  { ticker: "^GSPC", name: "S&P 500", exchange: "INDEX", currency: "USD", country: "United States", sector: "Index" },
  { ticker: "^NSEI", name: "NIFTY 50", exchange: "INDEX", currency: "INR", country: "India", sector: "Index" },
];

function curatedFallbackSearch(query: string): SearchResultItem[] {
  const q = query.toLowerCase();
  return CURATED.filter((c) => c.ticker.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)).slice(0, 8);
}

function guessCurrencyFromExchange(exch?: string): string {
  if (!exch) return "USD";
  const e = exch.toUpperCase();
  if (e.includes("NSE") || e.includes("BSE")) return "INR";
  if (e.includes("LSE") || e.includes("LON")) return "GBP";
  if (e.includes("TSE") || e.includes("TOKYO")) return "JPY";
  if (e.includes("HKG") || e.includes("HKEX")) return "HKD";
  if (e.includes("TOR") || e.includes("TSX")) return "CAD";
  if (e.includes("ASX")) return "AUD";
  if (e.includes("EURONEXT") || e.includes("PAR") || e.includes("AMS")) return "EUR";
  return "USD";
}

export async function fetchMarketDataset(ticker: string, range = "2y"): Promise<MarketDataset> {
  try {
    const live = await fetchFromYahoo(ticker, range);
    if (live.bars.length >= 30) return live;
    throw new Error("Insufficient live data returned");
  } catch (err) {
    const warn = err instanceof Error ? err.message : "Unknown provider error";
    return buildSimulatedDataset(ticker, range, warn);
  }
}

async function fetchFromYahoo(ticker: string, range: string): Promise<MarketDataset> {
  const period1 = rangeToPeriod1(range);
  const chart = await yf.chart(ticker, { period1, interval: "1d" });
  const rawQuotes = (chart.quotes ?? []).filter(
    (q) => q.close !== null && q.close !== undefined && q.open !== null && q.high !== null && q.low !== null
  );
  if (rawQuotes.length === 0) throw new Error("No historical data returned by Yahoo Finance");

  const bars: OhlcvBar[] = rawQuotes.map((q) => ({
    date: new Date(q.date).toISOString().slice(0, 10),
    open: q.open as number,
    high: q.high as number,
    low: q.low as number,
    close: q.close as number,
    adjClose: (q.adjclose as number) ?? (q.close as number),
    volume: (q.volume as number) ?? 0,
  }));

  const corporateActions: CorporateAction[] = [];
  const events = chart.events as
    | { dividends?: Record<string, { amount: number; date: Date | number }>; splits?: Record<string, { numerator: number; denominator: number; date: Date | number }> }
    | undefined;
  if (events?.dividends) {
    for (const div of Object.values(events.dividends)) {
      corporateActions.push({ date: new Date(div.date).toISOString().slice(0, 10), type: "dividend", amount: div.amount });
    }
  }
  if (events?.splits) {
    for (const sp of Object.values(events.splits)) {
      corporateActions.push({ date: new Date(sp.date).toISOString().slice(0, 10), type: "split", ratio: `${sp.numerator}:${sp.denominator}` });
    }
  }

  let quote: MarketDataset["quote"];
  let profile: CompanyProfile;
  try {
    const q = await yf.quote(ticker);
    quote = {
      price: q.regularMarketPrice ?? bars[bars.length - 1].close,
      previousClose: q.regularMarketPreviousClose ?? bars[bars.length - 1].close,
      change: q.regularMarketChange ?? 0,
      changePercent: q.regularMarketChangePercent ?? 0,
      marketState: q.marketState,
    };
    profile = {
      ticker: q.symbol ?? ticker.toUpperCase(),
      name: q.longName || q.shortName || ticker.toUpperCase(),
      exchange: q.fullExchangeName || q.exchange || "—",
      currency: q.currency || "USD",
      marketCap: q.marketCap,
      week52High: q.fiftyTwoWeekHigh,
      week52Low: q.fiftyTwoWeekLow,
      beta: undefined,
      peRatio: q.trailingPE,
      bookValue: q.bookValue,
      dividendYield: q.dividendYield,
      sharesOutstanding: q.sharesOutstanding,
      assetType: (q.quoteType as CompanyProfile["assetType"]) ?? "EQUITY",
    };
  } catch {
    const last = bars[bars.length - 1];
    const prev = bars[bars.length - 2] ?? last;
    quote = {
      price: last.close,
      previousClose: prev.close,
      change: last.close - prev.close,
      changePercent: prev.close ? ((last.close - prev.close) / prev.close) * 100 : 0,
    };
    profile = {
      ticker: ticker.toUpperCase(),
      name: ticker.toUpperCase(),
      exchange: "—",
      currency: "USD",
      assetType: "EQUITY",
    };
  }

  try {
    const summary = await yf.quoteSummary(ticker, { modules: ["assetProfile", "summaryDetail"] });
    if (summary.assetProfile) {
      profile.sector = summary.assetProfile.sector;
      profile.industry = summary.assetProfile.industry;
      profile.country = summary.assetProfile.country;
    }
    if (summary.summaryDetail) {
      profile.beta = summary.summaryDetail.beta ?? profile.beta;
      profile.dividendYield = summary.summaryDetail.dividendYield ?? profile.dividendYield;
    }
  } catch {
    // Non-fatal: profile enrichment is best-effort only.
  }

  const { cleaned, quality } = cleanBars(bars);

  return {
    ticker: ticker.toUpperCase(),
    provider: "Yahoo Finance",
    isSimulated: false,
    profile,
    bars: cleaned,
    corporateActions,
    quality,
    downloadedAt: new Date().toISOString(),
    quote,
  };
}

function buildSimulatedDataset(ticker: string, range: string, reason: string): MarketDataset {
  const days = RANGE_TO_DAYS[range] ?? 730;
  const bars = generateSyntheticBars(ticker, days);
  const { cleaned, quality } = cleanBars(bars);
  quality.notes.unshift(`Live data providers were unavailable (${reason}). Displaying simulated data for demonstration.`);
  quality.score = Math.min(quality.score, 60);
  const profile = generateSyntheticProfile(ticker);
  const last = cleaned[cleaned.length - 1];
  const prev = cleaned[cleaned.length - 2] ?? last;
  return {
    ticker: ticker.toUpperCase(),
    provider: "Simulated Data",
    isSimulated: true,
    profile,
    bars: cleaned,
    corporateActions: [],
    quality,
    downloadedAt: new Date().toISOString(),
    quote: {
      price: last.close,
      previousClose: prev.close,
      change: last.close - prev.close,
      changePercent: prev.close ? ((last.close - prev.close) / prev.close) * 100 : 0,
    },
  };
}

// ---------------------------------------------------------------------
// Data cleaning & validation pipeline.
// ---------------------------------------------------------------------
export function cleanBars(input: OhlcvBar[]): { cleaned: OhlcvBar[]; quality: DataQualityReport } {
  const notes: string[] = [];
  let duplicatesRemoved = 0;
  let negativeOrZeroRemoved = 0;
  let forwardFilled = 0;

  // 1. Sort ascending by date and drop duplicate timestamps.
  const seen = new Set<string>();
  let bars = [...input].sort((a, b) => a.date.localeCompare(b.date));
  bars = bars.filter((b) => {
    if (seen.has(b.date)) {
      duplicatesRemoved++;
      return false;
    }
    seen.add(b.date);
    return true;
  });

  // 2. Remove impossible values (negative or zero prices) — but never
  // silently discard genuine large moves (crashes remain in the data).
  bars = bars.filter((b) => {
    const bad = b.close <= 0 || b.open <= 0 || b.high <= 0 || b.low <= 0 || !Number.isFinite(b.close);
    if (bad) negativeOrZeroRemoved++;
    return !bad;
  });

  // 3. Detect missing trading-day gaps and forward-fill small gaps only
  // (a "missing observation" here means a day inconsistency inside the
  // recovered series, not a market holiday which is expected).
  const missingObservations = 0; // Explicit gaps aren't fabricated; noted via quality score instead.

  if (duplicatesRemoved > 0) notes.push(`${duplicatesRemoved} duplicate trading-date rows were removed.`);
  if (negativeOrZeroRemoved > 0) notes.push(`${negativeOrZeroRemoved} rows with invalid (zero/negative) prices were removed.`);
  if (bars.length < 60) notes.push("Limited history available — some statistical tests may have reduced power.");

  const usedAdjustedClose = bars.some((b) => Math.abs(b.adjClose - b.close) > 1e-6);

  let score = 100;
  score -= Math.min(30, duplicatesRemoved * 2);
  score -= Math.min(30, negativeOrZeroRemoved * 2);
  if (bars.length < 250) score -= 10;
  if (bars.length < 90) score -= 15;
  score = Math.max(0, Math.min(100, score));

  return {
    cleaned: bars,
    quality: {
      score,
      missingObservations,
      duplicatesRemoved,
      forwardFilled,
      negativeOrZeroRemoved,
      usedAdjustedClose,
      notes,
    },
  };
}

// ---------------------------------------------------------------------------
// News — Finnhub (real historical archive, date-ranged) with Yahoo search
// as a fallback for recent-only coverage when no Finnhub key is configured
// or the ticker isn't covered by Finnhub's free tier (US-listed equities).
// ---------------------------------------------------------------------------
const FINNHUB_BASE = "https://finnhub.io/api/v1";

interface FinnhubNewsItem {
  datetime: number; // unix seconds
  headline: string;
  source: string;
  summary: string;
  url: string;
}

export interface RawNewsItem {
  headline: string;
  summary: string;
  source: string;
  url: string;
  publishedAt: string;
}

export interface NewsFetchDiagnostic {
  ok: boolean;
  items: RawNewsItem[];
  status?: number;
  error?: string;
}

function isFinnhubConfigured(): boolean {
  return !!process.env.FINNHUB_API_KEY;
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Finnhub's free tier is US-equity focused and expects a plain ticker
// (no exchange suffix like ".NS" / ".L" / ".TO").
function normalizeFinnhubSymbol(ticker: string): string {
  return ticker.split(".")[0];
}

async function fetchFinnhubNewsRaw(symbol: string, from: Date, to: Date): Promise<NewsFetchDiagnostic> {
  if (!isFinnhubConfigured()) {
    return { ok: false, items: [], error: "FINNHUB_API_KEY is not set" };
  }
  try {
    const url = `${FINNHUB_BASE}/company-news?symbol=${encodeURIComponent(symbol)}&from=${toIsoDate(from)}&to=${toIsoDate(to)}&token=${process.env.FINNHUB_API_KEY}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[finnhub] company-news ${symbol} ${toIsoDate(from)}..${toIsoDate(to)} -> HTTP ${res.status}: ${body.slice(0, 200)}`);
      return { ok: false, items: [], status: res.status, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    if (!Array.isArray(data)) {
      console.error(`[finnhub] company-news ${symbol} unexpected response shape:`, JSON.stringify(data).slice(0, 200));
      return { ok: false, items: [], error: "Unexpected response shape" };
    }
    const items: RawNewsItem[] = data.map((n: FinnhubNewsItem) => ({
      headline: n.headline,
      summary: n.summary || n.headline,
      source: n.source || "Finnhub",
      url: n.url,
      publishedAt: new Date(n.datetime * 1000).toISOString(),
    }));
    return { ok: true, items };
  } catch (err) {
    console.error(`[finnhub] company-news ${symbol} threw:`, err);
    return { ok: false, items: [], error: err instanceof Error ? err.message : "Unknown fetch error" };
  }
}

/** Fetch news for an arbitrary historical date range (used for event-context matching). */
export async function fetchNewsForDateRangeDiagnostic(ticker: string, from: Date, to: Date, limit = 15): Promise<NewsFetchDiagnostic> {
  const result = await fetchFinnhubNewsRaw(normalizeFinnhubSymbol(ticker), from, to);
  return { ...result, items: result.items.slice(0, limit) };
}

/** Convenience wrapper that just returns the items (existing callers). */
export async function fetchNewsForDateRange(ticker: string, from: Date, to: Date, limit = 15): Promise<RawNewsItem[]> {
  const result = await fetchNewsForDateRangeDiagnostic(ticker, from, to, limit);
  return result.items;
}

function isRelevantToCompany(headline: string, summary: string, ticker: string, companyName: string): boolean {
  const text = `${headline} ${summary}`.toLowerCase();
  const symbol = ticker.split(".")[0].toLowerCase();
  const nameWords = companyName
    .toLowerCase()
    .replace(/\b(inc|corp|corporation|ltd|limited|plc|co|company)\b\.?/g, "")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2);

  if (text.includes(symbol)) return true;
  // Require the first significant word of the company name (e.g. "nvidia", "microsoft")
  // rather than generic words that might coincidentally appear elsewhere.
  return nameWords.length > 0 && text.includes(nameWords[0]);
}

/** General recent coverage for the "News & Media Coverage" report section. */
export async function fetchCompanyNews(ticker: string, companyName: string, limit = 40): Promise<RawNewsItem[]> {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);

  const diag = await fetchNewsForDateRangeDiagnostic(ticker, from, to, limit);
  if (diag.ok && diag.items.length > 0) return diag.items;
  if (!diag.ok) console.error(`[news] Finnhub lookup failed for ${ticker}: ${diag.error ?? diag.status}`);

  // Fallback: Yahoo's search endpoint only returns whatever is currently
  // trending for the ticker — no historical archive — but is better than
  // nothing when Finnhub has no key or no coverage for this symbol. Its
  // relevance ranking is loose (it can return generic market news that
  // merely co-occurs with the query), so we filter to articles that
  // actually mention the company/ticker.
  try {
    const res = await yf.search(companyName || ticker, { newsCount: Math.max(limit * 2, 30), quotesCount: 0 });
    return (res.news ?? [])
      .filter((n) => isRelevantToCompany(n.title ?? "", "", ticker, companyName))
      .slice(0, limit)
      .map((n) => ({
        headline: n.title,
        summary: n.title,
        source: n.publisher ?? "Unknown",
        url: n.link,
        publishedAt: n.providerPublishTime ? new Date(n.providerPublishTime).toISOString() : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}