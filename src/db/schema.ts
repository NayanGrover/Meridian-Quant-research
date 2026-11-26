import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  doublePrecision,
  jsonb,
  boolean,
} from "drizzle-orm/pg-core";

// A completed (or attempted) end-to-end quantitative analysis run.
// The full computed result is stored as JSON so an analysis can be
// re-opened instantly without re-running the statistical pipeline.
export const analyses = pgTable("analyses", {
  id: serial("id").primaryKey(),
  ticker: text("ticker").notNull(),
  companyName: text("company_name").notNull(),
  exchange: text("exchange"),
  currency: text("currency").notNull().default("USD"),
  sector: text("sector"),
  industry: text("industry"),
  forecastHorizon: integer("forecast_horizon").notNull().default(30),
  meanModel: text("mean_model"),
  volatilityModel: text("volatility_model"),
  recommendationScore: doublePrecision("recommendation_score"),
  recommendationCategory: text("recommendation_category"),
  modelConfidence: doublePrecision("model_confidence"),
  dataQualityScore: doublePrecision("data_quality_score"),
  provider: text("provider"),
  observations: integer("observations"),
  runtimeMs: integer("runtime_ms"),
  resultJson: jsonb("result_json").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const watchlistItems = pgTable("watchlist_items", {
  id: serial("id").primaryKey(),
  ticker: text("ticker").notNull(),
  companyName: text("company_name").notNull(),
  exchange: text("exchange"),
  currency: text("currency"),
  groupName: text("group_name").notNull().default("General"),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
});

export const searchHistory = pgTable("search_history", {
  id: serial("id").primaryKey(),
  query: text("query").notNull(),
  ticker: text("ticker"),
  companyName: text("company_name"),
  searchCount: integer("search_count").notNull().default(1),
  lastSearchedAt: timestamp("last_searched_at", { withTimezone: true }).notNull().defaultNow(),
});

// Single-row application settings table (local, single-user product).
export const appSettings = pgTable("app_settings", {
  id: integer("id").primaryKey().default(1),
  theme: text("theme").notNull().default("professional-light"),
  layoutMode: text("layout_mode").notNull().default("guided"),
  userLevel: text("user_level").notNull().default("intermediate"),
  defaultHorizon: integer("default_horizon").notNull().default(30),
  defaultConfidence: doublePrecision("default_confidence").notNull().default(0.95),
  defaultModelMode: text("default_model_mode").notNull().default("automatic"),
  arimaMaxP: integer("arima_max_p").notNull().default(3),
  arimaMaxD: integer("arima_max_d").notNull().default(2),
  arimaMaxQ: integer("arima_max_q").notNull().default(3),
  restoreSession: boolean("restore_session").notNull().default(true),
  lastTicker: text("last_ticker"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
