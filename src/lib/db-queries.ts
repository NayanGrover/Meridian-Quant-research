import { db } from "@/db";
import { analyses, appSettings, searchHistory, watchlistItems } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import type { AnalysisResult } from "./types";

export async function saveAnalysis(result: AnalysisResult) {
  const [row] = await db
    .insert(analyses)
    .values({
      ticker: result.ticker,
      companyName: result.data.profile.name,
      exchange: result.data.profile.exchange,
      currency: result.data.profile.currency,
      sector: result.data.profile.sector,
      industry: result.data.profile.industry,
      forecastHorizon: result.horizon,
      meanModel: result.meanModel.selectedModel,
      volatilityModel: result.volatility.selectedModel,
      recommendationScore: result.recommendation.score,
      recommendationCategory: result.recommendation.category,
      modelConfidence: result.recommendation.confidence,
      dataQualityScore: result.data.quality.score,
      provider: result.data.provider,
      observations: result.data.bars.length,
      runtimeMs: result.runtimeMs,
      resultJson: result,
    })
    .returning({ id: analyses.id });
  return row.id;
}

export async function listAnalyses(limit = 50) {
  return db
    .select({
      id: analyses.id,
      ticker: analyses.ticker,
      companyName: analyses.companyName,
      exchange: analyses.exchange,
      currency: analyses.currency,
      forecastHorizon: analyses.forecastHorizon,
      meanModel: analyses.meanModel,
      volatilityModel: analyses.volatilityModel,
      recommendationScore: analyses.recommendationScore,
      recommendationCategory: analyses.recommendationCategory,
      modelConfidence: analyses.modelConfidence,
      dataQualityScore: analyses.dataQualityScore,
      createdAt: analyses.createdAt,
    })
    .from(analyses)
    .orderBy(desc(analyses.createdAt))
    .limit(limit);
}

export async function getAnalysisById(id: number) {
  const [row] = await db.select().from(analyses).where(eq(analyses.id, id)).limit(1);
  return row ?? null;
}

export async function deleteAnalysisById(id: number) {
  await db.delete(analyses).where(eq(analyses.id, id));
}

export async function upsertSearchHistory(query: string, ticker?: string, companyName?: string) {
  try {
    const existing = await db.select().from(searchHistory).where(eq(searchHistory.query, query.toLowerCase())).limit(1);
    if (existing.length > 0) {
      await db
        .update(searchHistory)
        .set({ searchCount: sql`${searchHistory.searchCount} + 1`, lastSearchedAt: new Date(), ticker, companyName })
        .where(eq(searchHistory.id, existing[0].id));
    } else {
      await db.insert(searchHistory).values({ query: query.toLowerCase(), ticker, companyName });
    }
  } catch {
    // Non-critical: search history is a convenience feature only.
  }
}

export async function getRecentSearches(limit = 8) {
  return db.select().from(searchHistory).orderBy(desc(searchHistory.lastSearchedAt)).limit(limit);
}

export async function listWatchlist() {
  return db.select().from(watchlistItems).orderBy(desc(watchlistItems.addedAt));
}

export async function addWatchlistItem(item: { ticker: string; companyName: string; exchange?: string; currency?: string; groupName?: string }) {
  const [row] = await db.insert(watchlistItems).values(item).returning();
  return row;
}

export async function removeWatchlistItem(id: number) {
  await db.delete(watchlistItems).where(eq(watchlistItems.id, id));
}

export async function getSettings() {
  const rows = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
  if (rows.length > 0) return rows[0];
  const [created] = await db.insert(appSettings).values({ id: 1 }).returning();
  return created;
}

export async function updateSettings(patch: Partial<typeof appSettings.$inferInsert>) {
  await getSettings();
  const [row] = await db
    .update(appSettings)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(appSettings.id, 1))
    .returning();
  return row;
}
