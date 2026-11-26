import type { EventAnalysis, MarketEvent, NewsArticle, OhlcvBar } from "./types";
import { mean, stdDev } from "./math";
import { fetchCompanyNews, fetchNewsForDateRangeDiagnostic } from "./data-provider";

export function detectEvents(bars: OhlcvBar[], returns: number[], zThreshold = 2.75): MarketEvent[] {
  const m = mean(returns);
  const sd = stdDev(returns);
  const volumes = bars.map((b) => b.volume);
  const avgVolume = mean(volumes);
  const volSd = stdDev(volumes) || 1;

  const events: MarketEvent[] = [];
  for (let i = 0; i < returns.length; i++) {
    const z = sd > 0 ? (returns[i] - m) / sd : 0;
    if (Math.abs(z) < zThreshold) continue;
    const barIndex = i + 1; // returns[i] = bars[i+1] vs bars[i]
    const bar = bars[barIndex];
    const volumeZ = (bar.volume - avgVolume) / volSd;
    const volumeChangePct = i > 0 ? ((bar.volume - bars[barIndex - 1].volume) / Math.max(1, bars[barIndex - 1].volume)) * 100 : null;
    const magnitude = Math.min(1, Math.abs(z) / 6);
    const volumeBoost = Math.min(1, Math.max(0, volumeZ) / 4);
    const severity = Math.round(Math.min(100, (magnitude * 0.75 + volumeBoost * 0.25) * 100));
    events.push({
      date: bar.date,
      price: bar.close,
      returnPct: returns[i] * 100,
      zScore: z,
      volumeChangePct,
      severity,
      classification: z > 0 ? "Positive Extreme" : "Negative Extreme",
      possibleContext: null,
      newsCount: 0,
    });
  }
  return events.sort((a, b) => b.severity - a.severity);
}

function simpleSentiment(text: string): NewsArticle["sentiment"] {
  const positiveWords = ["beat", "surge", "record", "growth", "upgrade", "rally", "profit", "strong", "gain", "soar", "up", "positive", "expands", "wins"];
  const negativeWords = ["miss", "fall", "plunge", "downgrade", "loss", "weak", "concern", "probe", "lawsuit", "cut", "drop", "decline", "warns", "recall"];
  const lower = text.toLowerCase();
  let score = 0;
  for (const w of positiveWords) if (lower.includes(w)) score++;
  for (const w of negativeWords) if (lower.includes(w)) score--;
  if (score > 0) return "Positive";
  if (score < 0) return "Negative";
  return "Neutral";
}

export async function mapEventsToNews(events: MarketEvent[], ticker: string, companyName: string): Promise<{ events: MarketEvent[]; news: NewsArticle[]; newsAvailable: boolean }> {
  const allArticles: NewsArticle[] = [];
  let newsAvailable = true;

  // 1. General recent coverage — populates the "News & Media Coverage" section.
  let recentRaw: Awaited<ReturnType<typeof fetchCompanyNews>> = [];
  try {
    recentRaw = await fetchCompanyNews(ticker, companyName, 20);
    if (recentRaw.length === 0) newsAvailable = false;
  } catch {
    newsAvailable = false;
  }
  for (const n of recentRaw) {
    allArticles.push({
      headline: n.headline,
      summary: n.summary,
      source: n.source,
      url: n.url,
      publishedAt: n.publishedAt,
      sentiment: simpleSentiment(n.headline),
      relevanceScore: 55,
    });
  }

  // 2. Targeted historical lookup around each significant event's own date —
  // this is what actually finds context for events from months/years ago,
  // since it queries that specific window directly rather than relying on
  // whatever happens to be "recent" right now.
  const topEvents = events.slice(0, 10);
  const WINDOW_DAYS = 4;

  for (const event of topEvents) {
    const eventDate = new Date(event.date);
    const from = new Date(eventDate);
    from.setDate(from.getDate() - WINDOW_DAYS);
    const to = new Date(eventDate);
    to.setDate(to.getDate() + WINDOW_DAYS);

    let windowArticles: NewsArticle[] = [];
    let diagFailed = false;
    let diagReason = "";
    try {
      const diag = await fetchNewsForDateRangeDiagnostic(ticker, from, to, 10);
      diagFailed = !diag.ok;
      diagReason = diag.error ?? (diag.status ? `HTTP ${diag.status}` : "");
      windowArticles = diag.items.map((n) => ({
        headline: n.headline,
        summary: n.summary,
        source: n.source,
        url: n.url,
        publishedAt: n.publishedAt,
        sentiment: simpleSentiment(n.headline),
        relevanceScore: 60,
      }));
    } catch (err) {
      diagFailed = true;
      diagReason = err instanceof Error ? err.message : "Unknown error";
    }

    if (windowArticles.length === 0) {
      // No article found for this window. We deliberately leave possibleContext
      // as null rather than surfacing an explanatory string in the UI/report —
      // the reason (rate limit, provider coverage gap, genuinely no coverage)
      // isn't useful to the end reader. Diagnostics still go to the server log.
      if (diagFailed) {
        console.warn(`[events] news lookup failed for ${event.date}: ${diagReason || "unknown error"}`);
      }
      event.possibleContext = null;
      continue;
    }

    // Closest article to the event date is treated as the primary context.
    const eventTime = eventDate.getTime();
    let best = windowArticles[0];
    let bestDist = Infinity;
    for (const a of windowArticles) {
      const dist = Math.abs(new Date(a.publishedAt).getTime() - eventTime);
      if (dist < bestDist) {
        bestDist = dist;
        best = a;
      }
    }

    best.relatedEventDate = event.date;
    best.relevanceScore = 85;
    event.possibleContext = best.headline;
    event.newsCount = windowArticles.length;

    for (const a of windowArticles) {
      if (!allArticles.some((existing) => existing.url === a.url)) allArticles.push(a);
    }
  }

  return { events, news: allArticles, newsAvailable };
}

export function buildEventAnalysis(allEvents: MarketEvent[], news: NewsArticle[], newsAvailable: boolean): EventAnalysis {
  const positiveCount = allEvents.filter((e) => e.classification === "Positive Extreme").length;
  const negativeCount = allEvents.filter((e) => e.classification === "Negative Extreme").length;
  const mostSignificant = allEvents.length > 0 ? allEvents.reduce((a, b) => (a.severity > b.severity ? a : b)) : null;
  const averageSeverity = allEvents.length > 0 ? allEvents.reduce((a, e) => a + e.severity, 0) / allEvents.length : 0;

  const interpretation = allEvents.length === 0
    ? "No statistically extreme price movements were detected over the analysed period."
    : `${allEvents.length} statistically unusual price movements were detected (${positiveCount} positive, ${negativeCount} negative). ${
        mostSignificant ? `The most significant event occurred on ${mostSignificant.date} with a ${mostSignificant.returnPct.toFixed(1)}% move (severity ${mostSignificant.severity}/100).` : ""
      } ${newsAvailable ? "Historical news headlines were looked up directly around each event's own date to provide possible context." : "News context could not be retrieved for this session; event detection continues using price/volume statistics alone."}`;

  return {
    events: allEvents.slice(0, 40),
    totalDetected: allEvents.length,
    positiveCount,
    negativeCount,
    mostSignificant,
    averageSeverity,
    news: news.slice(0, 20),
    newsAvailable,
    interpretation,
  };
}