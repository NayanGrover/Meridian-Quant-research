import React from "react";
import { Document, Page, Text, View, StyleSheet, Svg, Polyline, Line as SvgLine } from "@react-pdf/renderer";
import type { AnalysisResult } from "./types";
import { currencySymbol, formatDate } from "./format";

const styles = StyleSheet.create({
  page: { paddingTop: 56, paddingBottom: 48, paddingHorizontal: 40, fontSize: 10, fontFamily: "Helvetica", color: "#1e293b" },
  header: { position: "absolute", top: 20, left: 40, right: 40, fontSize: 8, color: "#64748b", flexDirection: "row", justifyContent: "space-between", borderBottom: "1px solid #e2e8f0", paddingBottom: 6 },
  footer: { position: "absolute", bottom: 20, left: 40, right: 40, fontSize: 7, color: "#94a3b8", textAlign: "center", borderTop: "1px solid #e2e8f0", paddingTop: 6 },
  h1: { fontSize: 22, fontWeight: 700, marginBottom: 6, color: "#0f172a" },
  h2: { fontSize: 14, fontWeight: 700, marginTop: 18, marginBottom: 8, color: "#0f172a", borderBottom: "2px solid #0f766e", paddingBottom: 4 },
  h3: { fontSize: 11, fontWeight: 700, marginTop: 10, marginBottom: 4, color: "#0f172a" },
  p: { fontSize: 9.5, lineHeight: 1.5, marginBottom: 6, color: "#334155" },
  small: { fontSize: 8, color: "#64748b" },
  row: { flexDirection: "row", marginBottom: 3 },
  label: { width: 180, fontSize: 9, color: "#64748b" },
  value: { fontSize: 9, color: "#0f172a", fontWeight: 700 },
  table: { marginTop: 6, marginBottom: 10 },
  tr: { flexDirection: "row", borderBottom: "1px solid #e2e8f0", paddingVertical: 4 },
  th: { flex: 1, fontSize: 8, fontWeight: 700, color: "#0f172a" },
  td: { flex: 1, fontSize: 8.5, color: "#334155" },
  badge: { fontSize: 10, fontWeight: 700, padding: 6, backgroundColor: "#ecfdf5", color: "#047857", borderRadius: 4, alignSelf: "flex-start" },
  disclaimerBox: { marginTop: 10, padding: 10, backgroundColor: "#fff7ed", border: "1px solid #fdba74", borderRadius: 4 },
  disclaimerText: { fontSize: 7.5, color: "#9a3412", lineHeight: 1.4 },
  chartBox: { marginTop: 8, marginBottom: 12, borderRadius: 4, border: "1px solid #e2e8f0", paddingBottom: 6 },
  chartTitle: { fontSize: 9, fontWeight: 700, padding: 8, color: "#0f172a" },
  legendRow: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 8, marginTop: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", marginRight: 12, marginBottom: 4 },
  legendSwatch: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
  legendText: { fontSize: 7, color: "#475569" },
  statGridRow: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 6, paddingBottom: 8 },
  statCard: { width: "31.5%", margin: "1%", padding: 9, backgroundColor: "#f8fafc", borderRadius: 5, border: "1px solid #e2e8f0" },
  statCardLabel: { fontSize: 7, color: "#64748b", marginBottom: 4 },
  statCardValue: { fontSize: 13, fontWeight: 700 },
  newsCard: { marginBottom: 8, padding: 8, backgroundColor: "#f8fafc", borderRadius: 4, border: "1px solid #e2e8f0" },
  newsHeadline: { fontSize: 9, fontWeight: 700, color: "#0f172a", marginBottom: 2 },
  newsMeta: { fontSize: 7, color: "#64748b", marginBottom: 3 },
  newsSummary: { fontSize: 8, color: "#334155", lineHeight: 1.4 },
  sentimentBadge: { fontSize: 6.5, fontWeight: 700, paddingVertical: 1.5, paddingHorizontal: 5, borderRadius: 3 },
});

const DISCLAIMER =
  "FOR EDUCATIONAL AND RESEARCH PURPOSES ONLY. This software is developed for educational and research purposes only. The developers are NOT SEBI-registered investment advisors. This report does not constitute financial, investment, legal, or tax advice. Forecasts are statistical estimates based on historical data and may not represent future outcomes. Users are solely responsible for their investment decisions.";

// ---------------------------------------------------------------------------
// Watermark: repeats the name in a grid across every page
// ---------------------------------------------------------------------------
function Watermark() {
  const cells: React.ReactNode[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      cells.push(
        <Text
          key={`wm-${row}-${col}`}
          style={{
            position: "absolute",
            top: 70 + row * 190,
            left: 30 + col * 170,
            fontSize: 42,
            color: "#94a3b8",
            opacity: 0.09,
            transform: "rotate(-35deg)",
            width: 260,
          }}
        >
          NAYAN GROVER
        </Text>
      );
    }
  }
  return <>{cells}</>;
}

function HeaderFooter({ result }: { result: AnalysisResult }) {
  return (
    <>
      <View style={styles.header} fixed>
        <Text>Meridian Quant Research — {result.data.profile.name} ({result.ticker})</Text>
        <Text>Generated {formatDate(result.requestedAt)}</Text>
      </View>
      <View style={styles.footer} fixed>
        <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}  |  For educational and research purposes only — not investment advice.`} />
      </View>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Stat card grid — a clean figure for comparing a handful of single values
// (VaR by method, risk ratios, distribution metrics) without a bar chart.
// ---------------------------------------------------------------------------
function StatGrid({
  title,
  items,
}: {
  title: string;
  items: { label: string; value: string; tone?: "positive" | "negative" | "neutral"; highlight?: boolean }[];
}) {
  return (
    <View style={styles.chartBox} wrap={false}>
      <Text style={styles.chartTitle}>{title}</Text>
      <View style={styles.statGridRow}>
        {items.map((it, i) => {
          const color = it.tone === "negative" ? "#dc2626" : it.tone === "positive" ? "#047857" : "#0f172a";
          return (
            <View
              key={it.label || i}
              style={[
                styles.statCard,
                it.highlight ? { backgroundColor: "#ecfdf5", borderColor: "#6ee7b7" } : {}
              ]}
            >
              <Text style={styles.statCardLabel}>{it.label}</Text>
              <Text style={[styles.statCardValue, { color }]}>{it.value}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Real line chart (SVG) — price history + forecast + moving averages,
// mirroring the interactive chart shown in the web dashboard.
// ---------------------------------------------------------------------------
interface ChartSeries {
  name: string;
  color: string;
  dashed?: boolean;
  points: number[]; // aligned by shared index; NaN = no data at that index
}

function pad(arr: number[], atStart: number, total: number): number[] {
  const out = new Array(total).fill(NaN);
  arr.forEach((v, i) => {
    if (atStart + i < total) out[atStart + i] = v;
  });
  return out;
}

function PriceForecastChart({ result }: { result: AnalysisResult }) {
  const cur = currencySymbol(result.data.profile.currency);
  const bars = result.data.bars;
  if (!bars || bars.length < 2) return null;

  const sampleCount = Math.min(40, bars.length);
  const fCount = Math.min(12, Math.max(2, result.forecast.priceForecast.length));
  const totalLen = sampleCount + fCount;

  const histIdx = Array.from({ length: sampleCount }, (_, i) => Math.round((i / (sampleCount - 1)) * (bars.length - 1)));
  const histClose = histIdx.map((idx) => bars[idx].close);

  const sma50Arr = result.trend.sma["SMA50"] ?? [];
  const sma200Arr = result.trend.sma["SMA200"] ?? [];
  const sma50Vals = histIdx.map((idx) => sma50Arr[idx]?.value ?? NaN);
  const sma200Vals = histIdx.map((idx) => sma200Arr[idx]?.value ?? NaN);

  const forecastPts = result.forecast.priceForecast;
  const fIdx = Array.from({ length: fCount }, (_, i) => Math.round((i / (fCount - 1)) * (forecastPts.length - 1)));
  const forecastVals = fIdx.map((idx) => forecastPts[idx].value);
  const forecastUpper = fIdx.map((idx) => forecastPts[idx].upper);
  const forecastLower = fIdx.map((idx) => forecastPts[idx].lower);

  const historicalSeries = pad(histClose, 0, totalLen);
  const sma50Series = pad(sma50Vals, 0, totalLen);
  const sma200Series = pad(sma200Vals, 0, totalLen);
  const forecastSeries = pad([histClose[sampleCount - 1], ...forecastVals], sampleCount - 1, totalLen);
  const upperSeries = pad([histClose[sampleCount - 1], ...forecastUpper], sampleCount - 1, totalLen);
  const lowerSeries = pad([histClose[sampleCount - 1], ...forecastLower], sampleCount - 1, totalLen);

  const series: ChartSeries[] = [
    { name: "Historical Price", color: "#0f172a", points: historicalSeries },
    { name: "SMA 50", color: "#f59e0b", points: sma50Series },
    { name: "SMA 200", color: "#6366f1", points: sma200Series },
    { name: "Upper Bound", color: "#0d9488", dashed: true, points: upperSeries },
    { name: "Lower Bound", color: "#0d9488", dashed: true, points: lowerSeries },
    { name: "Forecast", color: "#059669", points: forecastSeries },
  ];

  const allValues = series.flatMap((s) => s.points.filter((v) => Number.isFinite(v)));
  const minV = Math.min(...allValues);
  const maxV = Math.max(...allValues);
  const range = maxV - minV || 1;

  const width = 500;
  const height = 190;
  const padX = 6;
  const padY = 6;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const toXY = (i: number, v: number): [number, number] => {
    const x = padX + (i / (totalLen - 1)) * chartW;
    const y = padY + chartH - ((v - minV) / range) * chartH;
    return [x, y];
  };

  const startDate = bars[0].date;
  const midDate = bars[Math.floor(bars.length / 2)].date;
  const endDate = forecastPts[forecastPts.length - 1]?.date ?? bars[bars.length - 1].date;

  return (
    <View style={styles.chartBox} wrap={false}>
      <Text style={styles.chartTitle}>Price History, Moving Averages & {result.horizon}-Day Forecast</Text>
      <View style={{ flexDirection: "row", paddingHorizontal: 8 }}>
        <View style={{ width: 44, height, justifyContent: "space-between", paddingVertical: 2 }}>
          <Text style={{ fontSize: 6.5, color: "#64748b" }}>{cur}{maxV.toFixed(0)}</Text>
          <Text style={{ fontSize: 6.5, color: "#64748b" }}>{cur}{((maxV + minV) / 2).toFixed(0)}</Text>
          <Text style={{ fontSize: 6.5, color: "#64748b" }}>{cur}{minV.toFixed(0)}</Text>
        </View>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <SvgLine x1={padX} y1={padY} x2={padX} y2={padY + chartH} stroke="#e2e8f0" strokeWidth={1} />
          <SvgLine x1={padX} y1={padY + chartH / 2} x2={padX + chartW} y2={padY + chartH / 2} stroke="#f1f5f9" strokeWidth={0.75} />
          <SvgLine x1={padX} y1={padY + chartH} x2={padX + chartW} y2={padY + chartH} stroke="#e2e8f0" strokeWidth={1} />
          {series.map((s, si) => {
            const pts = s.points
              .map((v, i) => (Number.isFinite(v) ? toXY(i, v) : null))
              .filter((p): p is [number, number] => p !== null);
            if (pts.length < 2) return null;
            const pointsStr = pts.map(([x, y]) => `${x},${y}`).join(" ");
            return (
              <Polyline
                key={si}
                points={pointsStr}
                fill="none"
                stroke={s.color}
                strokeWidth={s.name === "Historical Price" ? 1.4 : 1.1}
                strokeDasharray={s.dashed ? "3,2" : undefined}
              />
            );
          })}
        </Svg>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 52, marginTop: 2 }}>
        <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>{formatDate(startDate)}</Text>
        <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>{formatDate(midDate)}</Text>
        <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>{formatDate(endDate)}</Text>
      </View>
      <View style={styles.legendRow}>
        {series
          .filter((s) => s.name !== "Lower Bound")
          .map((s, i) => (
            <View key={i} style={styles.legendItem}>
              <View style={[styles.legendSwatch, { backgroundColor: s.color }]} />
              <Text style={styles.legendText}>{s.name === "Upper Bound" ? "Forecast Range" : s.name}</Text>
            </View>
          ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Time-series line chart — for any {date, value}[] series (volatility,
// rolling stats, forecast trajectories, etc.)
// ---------------------------------------------------------------------------
function SeriesLineChart({
  title,
  points,
  color = "#0f766e",
  suffix = "",
  fill = true,
}: {
  title: string;
  points: { date: string; value: number | null }[];
  color?: string;
  suffix?: string;
  fill?: boolean;
}) {
  const clean = (points ?? []).filter((p): p is { date: string; value: number } => Number.isFinite(p.value));
  if (clean.length < 2) return null;

  const width = 500;
  const height = 150;
  const padX = 6;
  const padY = 8;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const values = clean.map((p) => p.value);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const isFlat = maxV - minV < 1e-9;
  const range = isFlat ? 1 : maxV - minV;

  const toXY = (i: number, v: number): [number, number] => {
    const x = padX + (i / (clean.length - 1)) * chartW;
    const y = isFlat ? padY + chartH / 2 : padY + chartH - ((v - minV) / range) * chartH;
    return [x, y];
  };

  const pts = clean.map((p, i) => toXY(i, p.value));
  const lineStr = pts.map(([x, y]) => `${x},${y}`).join(" ");
  const areaStr = fill
    ? `${padX},${padY + chartH} ${lineStr} ${padX + chartW},${padY + chartH}`
    : "";

  const zeroCrossesRange = minV < 0 && maxV > 0;
  const zeroY = zeroCrossesRange ? padY + chartH - ((0 - minV) / range) * chartH : null;

  return (
    <View style={styles.chartBox} wrap={false}>
      <Text style={styles.chartTitle}>{title}</Text>
      {isFlat && (
        <Text style={{ fontSize: 7, color: "#94a3b8", paddingHorizontal: 8, marginTop: -4, marginBottom: 4 }}>
          Constant at {maxV.toFixed(1)}{suffix} across the horizon (the selected model projects flat forward volatility).
        </Text>
      )}
      <View style={{ flexDirection: "row", paddingHorizontal: 8 }}>
        <View style={{ width: 46, height, justifyContent: isFlat ? "center" : "space-between", paddingVertical: 2 }}>
          {isFlat ? (
            <Text style={{ fontSize: 6.5, color: "#64748b" }}>{maxV.toFixed(1)}{suffix}</Text>
          ) : (
            <>
              <Text style={{ fontSize: 6.5, color: "#64748b" }}>{maxV.toFixed(1)}{suffix}</Text>
              {zeroY !== null && <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>0{suffix}</Text>}
              <Text style={{ fontSize: 6.5, color: "#64748b" }}>{minV.toFixed(1)}{suffix}</Text>
            </>
          )}
        </View>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          {fill && !isFlat && <Polyline points={areaStr} fill={color} fillOpacity={0.12} stroke="none" />}
          {zeroY !== null && !isFlat && (
            <SvgLine x1={padX} y1={zeroY} x2={padX + chartW} y2={zeroY} stroke="#cbd5e1" strokeWidth={0.75} strokeDasharray="3,2" />
          )}
          <SvgLine x1={padX} y1={padY + chartH} x2={padX + chartW} y2={padY + chartH} stroke="#e2e8f0" strokeWidth={1} />
          <Polyline points={lineStr} fill="none" stroke={color} strokeWidth={1.3} />
        </Svg>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 54, marginTop: 2 }}>
        <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>{formatDate(clean[0].date)}</Text>
        <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>{formatDate(clean[Math.floor(clean.length / 2)].date)}</Text>
        <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>{formatDate(clean[clean.length - 1].date)}</Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Backtest visual — actual vs predicted price during walk-forward testing,
// with the model's confidence band shaded behind it.
// ---------------------------------------------------------------------------
function BacktestChart({ points, currency }: { points: { date: string; actual: number; predicted: number; lower: number; upper: number }[]; currency: string }) {
  if (!points || points.length < 2) return null;

  const sampleCount = Math.min(50, points.length);
  const idx = Array.from({ length: sampleCount }, (_, i) => Math.round((i / (sampleCount - 1)) * (points.length - 1)));
  const sample = idx.map((i) => points[i]);

  const width = 500;
  const height = 190;
  const padX = 6;
  const padY = 6;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const allVals = sample.flatMap((p) => [p.actual, p.predicted, p.lower, p.upper]).filter((v) => Number.isFinite(v));
  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals);
  const range = maxV - minV || 1;

  const toXY = (i: number, v: number): [number, number] => {
    const x = padX + (i / (sample.length - 1)) * chartW;
    const y = padY + chartH - ((v - minV) / range) * chartH;
    return [x, y];
  };

  const actualPts = sample.map((p, i) => toXY(i, p.actual));
  const predictedPts = sample.map((p, i) => toXY(i, p.predicted));
  const upperPts = sample.map((p, i) => toXY(i, p.upper));
  const lowerPts = sample.map((p, i) => toXY(i, p.lower));

  const bandPolygon = [...upperPts, ...lowerPts.slice().reverse()].map(([x, y]) => `${x},${y}`).join(" ");

  return (
    <View style={styles.chartBox} wrap={false}>
      <Text style={styles.chartTitle}>Walk-Forward Backtest: Actual vs Predicted Price</Text>
      <View style={{ flexDirection: "row", paddingHorizontal: 8 }}>
        <View style={{ width: 44, height, justifyContent: "space-between", paddingVertical: 2 }}>
          <Text style={{ fontSize: 6.5, color: "#64748b" }}>{currency}{maxV.toFixed(0)}</Text>
          <Text style={{ fontSize: 6.5, color: "#64748b" }}>{currency}{minV.toFixed(0)}</Text>
        </View>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <Polyline points={bandPolygon} fill="#0d9488" fillOpacity={0.08} stroke="none" />
          <SvgLine x1={padX} y1={padY + chartH} x2={padX + chartW} y2={padY + chartH} stroke="#e2e8f0" strokeWidth={1} />
          <Polyline points={actualPts.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="#0f172a" strokeWidth={1.4} />
          <Polyline points={predictedPts.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="#059669" strokeWidth={1.2} strokeDasharray="3,2" />
        </Svg>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 52, marginTop: 2 }}>
        <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>{formatDate(sample[0].date)}</Text>
        <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>{formatDate(sample[Math.floor(sample.length / 2)].date)}</Text>
        <Text style={{ fontSize: 6.5, color: "#94a3b8" }}>{formatDate(sample[sample.length - 1].date)}</Text>
      </View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: "#0f172a" }]} />
          <Text style={styles.legendText}>Actual</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: "#059669" }]} />
          <Text style={styles.legendText}>Predicted</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: "#0d9488", opacity: 0.3 }]} />
          <Text style={styles.legendText}>Confidence Band</Text>
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// News article card
// ---------------------------------------------------------------------------
function sentimentColor(sentiment: string): { bg: string; fg: string } {
  if (sentiment === "Positive") return { bg: "#ecfdf5", fg: "#047857" };
  if (sentiment === "Negative") return { bg: "#fef2f2", fg: "#dc2626" };
  return { bg: "#f1f5f9", fg: "#475569" };
}

function NewsCard({ headline, summary, source, publishedAt, sentiment }: { headline: string; summary: string; source: string; publishedAt: string; sentiment: string }) {
  const tone = sentimentColor(sentiment);
  return (
    <View style={styles.newsCard} wrap={false}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
        <Text style={[styles.newsHeadline, { flex: 1, marginRight: 6 }]}>{headline}</Text>
        <Text style={[styles.sentimentBadge, { backgroundColor: tone.bg, color: tone.fg }]}>{sentiment}</Text>
      </View>
      <Text style={styles.newsMeta}>{source} · {formatDate(publishedAt)}</Text>
      <Text style={styles.newsSummary}>{summary}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Main report document
// ---------------------------------------------------------------------------
export function AnalysisPdfReport({ result }: { result: AnalysisResult }) {
  const cur = currencySymbol(result.data.profile.currency);
  const last = result.forecast.priceForecast[result.forecast.priceForecast.length - 1];
  const hasVar = !!result.risk.varAnalysis;

  // section numbering shifts by one once the VaR section is inserted
  const n = (base: number) => (hasVar ? base + 1 : base);

  return (
    <Document title={`${result.ticker} Quantitative Research Report`} author="Meridian Quant Research">
      {/* Cover Page */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <Text style={{ fontSize: 9, color: "#0f766e", fontWeight: 700, marginBottom: 40 }}>MERIDIAN QUANT RESEARCH</Text>
        <Text style={styles.h1}>Quantitative Forecast Report</Text>
        <Text style={{ fontSize: 16, marginBottom: 20, color: "#334155" }}>{result.data.profile.name}</Text>
        <Row label="Ticker" value={result.ticker} />
        <Row label="Exchange" value={result.data.profile.exchange || "—"} />
        <Row label="Currency" value={result.data.profile.currency} />
        <Row label="Sector" value={result.data.profile.sector || "—"} />
        <Row label="Analysis Date" value={formatDate(result.requestedAt)} />
        <Row label="Forecast Horizon" value={`${result.horizon} Trading Days`} />
        <Row label="Mean Model" value={result.meanModel.selectedModel} />
        <Row label="Volatility Model" value={result.volatility.selectedModel} />
        <Row label="Data Provider" value={result.data.provider} />
        <View style={styles.disclaimerBox}>
          <Text style={styles.disclaimerText}>{DISCLAIMER}</Text>
        </View>
        <HeaderFooter result={result} />
      </Page>

      {/* 1. Executive Summary + Price Chart */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <HeaderFooter result={result} />
        <Text style={styles.h2}>1. Executive Summary</Text>
        <View style={styles.badge}>
          <Text>{result.recommendation.category} · Score {result.recommendation.score}/100 · Confidence {result.recommendation.confidence}/100</Text>
        </View>
        <Text style={styles.p}>{result.forecast.interpretation}</Text>
        <Text style={styles.h3}>Key Figures</Text>
        <Row label="Current Price" value={`${cur}${result.data.quote?.price.toFixed(2) ?? "—"}`} />
        <Row label={`${result.horizon}-Day Forecast Price`} value={`${cur}${last?.value.toFixed(2) ?? "—"}`} />
        <Row label="Expected Return" value={`${result.forecast.expectedReturnPct.toFixed(2)}%`} />
        <Row label="Backtest Reliability Score" value={`${result.backtest.reliabilityScore}/100`} />

        <PriceForecastChart result={result} />
      </Page>

      {/* 2-4. Data Quality, Descriptive Stats, Stationarity */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <HeaderFooter result={result} />
        <Text style={styles.h2}>2. Asset Overview & Data Quality</Text>
        <Row label="Observations" value={`${result.data.bars.length} trading days`} />
        <Row label="Data Quality Score" value={`${result.data.quality.score}/100`} />
        <Row label="Duplicates Removed" value={`${result.data.quality.duplicatesRemoved}`} />
        <Row label="Invalid Rows Removed" value={`${result.data.quality.negativeOrZeroRemoved}`} />
        {result.data.quality.notes.map((noteText, i) => (
          <Text key={i} style={styles.small}>• {noteText}</Text>
        ))}

        <Text style={styles.h2}>3. Descriptive Statistics (Log Returns)</Text>
        <Row label="Mean (annualized)" value={`${(result.descriptive.annualizedReturn ?? 0).toFixed(2)}%`} />
        <Row label="Std. Deviation (annualized)" value={`${(result.descriptive.annualizedVol ?? 0).toFixed(2)}%`} />
        <Row label="Skewness" value={result.descriptive.skewness.toFixed(3)} />
        <Row label="Excess Kurtosis" value={result.descriptive.excessKurtosis.toFixed(3)} />
        <Text style={styles.p}>{result.distribution.interpretation}</Text>

        <StatGrid
          title="Return Distribution Metrics"
          items={[
            {
              label: "Mean Return (annualized)",
              value: `${(result.descriptive.annualizedReturn ?? 0).toFixed(2)}%`,
              tone: (result.descriptive.annualizedReturn ?? 0) >= 0 ? "positive" : "negative",
            },
            {
              label: "Skewness",
              value: result.descriptive.skewness.toFixed(3),
              tone: result.descriptive.skewness >= 0 ? "positive" : "negative",
            },
            { label: "Excess Kurtosis", value: result.descriptive.excessKurtosis.toFixed(3) },
          ]}
        />

        <Text style={styles.h2}>4. Stationarity Analysis</Text>
        <View style={styles.table}>
          <View style={styles.tr}>
            <Text style={styles.th}>Series</Text>
            <Text style={styles.th}>ADF p-value</Text>
            <Text style={styles.th}>KPSS p-value</Text>
            <Text style={styles.th}>Stationary</Text>
          </View>
          {result.stationarity.phases.map((ph, i) => (
            <View style={styles.tr} key={i}>
              <Text style={styles.td}>{ph.series}</Text>
              <Text style={styles.td}>{ph.adf.pValue?.toFixed(4) ?? "n/a"}</Text>
              <Text style={styles.td}>{ph.kpss.pValue?.toFixed(4) ?? "n/a"}</Text>
              <Text style={styles.td}>{ph.isStationary ? "Yes" : "No"}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.p}>{result.stationarity.interpretation}</Text>
      </Page>

      {/* 5. Trend Analysis + 6. Correlation */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <HeaderFooter result={result} />
        <Text style={styles.h2}>5. Trend Analysis</Text>
        <Row label="Current Trend" value={result.trend.currentTrend} />
        <Text style={styles.p}>{result.trend.interpretation}</Text>
        <SeriesLineChart
          title="Rolling Volatility (annualized %) — Full History"
          points={result.trend.rollingVolatility}
          color="#dc2626"
          suffix="%"
        />
        <SeriesLineChart
          title="Rolling Sharpe Ratio — Full History"
          points={result.trend.rollingSharpe}
          color="#0f766e"
          suffix=""
        />

        <Text style={styles.h2}>6. Correlation & Autocorrelation</Text>
        <Text style={styles.p}>{result.correlation.interpretation}</Text>
        <Row label="Ljung-Box (raw series) p-value" value={result.correlation.ljungBoxRaw.pValue?.toFixed(4) ?? "n/a"} />
        <Row label="Suggested AR order" value={`${result.correlation.suggestedAr}`} />
        <Row label="Suggested MA order" value={`${result.correlation.suggestedMa}`} />
        <View style={styles.table}>
          <View style={styles.tr}>
            <Text style={styles.th}>Lag</Text>
            <Text style={styles.th}>ACF</Text>
            <Text style={styles.th}>PACF</Text>
          </View>
          {result.correlation.acf.slice(0, 6).map((point, i) => (
            <View style={styles.tr} key={i}>
              <Text style={styles.td}>{point.lag}</Text>
              <Text style={styles.td}>{point.value.toFixed(3)}</Text>
              <Text style={styles.td}>{result.correlation.pacf[i]?.value.toFixed(3) ?? "—"}</Text>
            </View>
          ))}
        </View>
      </Page>

      {/* 7. Mean Model, 8. Residuals, 9. Volatility */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <HeaderFooter result={result} />
        <Text style={styles.h2}>7. Mean Model Selection</Text>
        <Text style={styles.p}>{result.meanModel.interpretation}</Text>
        <View style={styles.table}>
          <View style={styles.tr}>
            <Text style={styles.th}>Model</Text>
            <Text style={styles.th}>AIC</Text>
            <Text style={styles.th}>BIC</Text>
            <Text style={styles.th}>Converged</Text>
          </View>
          {result.meanModel.candidates.slice(0, 8).map((c, i) => (
            <View style={styles.tr} key={i}>
              <Text style={styles.td}>{c.order ?? c.name}</Text>
              <Text style={styles.td}>{c.aic?.toFixed(1) ?? "—"}</Text>
              <Text style={styles.td}>{c.bic?.toFixed(1) ?? "—"}</Text>
              <Text style={styles.td}>{c.converged ? "Yes" : "No"}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.h2}>8. Residual Diagnostics</Text>
        <Row label="Ljung-Box p-value" value={result.meanModel.residuals.ljungBox.pValue?.toFixed(4) ?? "n/a"} />
        <Row label="ARCH-LM p-value" value={result.meanModel.residuals.archLm.pValue?.toFixed(4) ?? "n/a"} />
        <Text style={styles.p}>{result.meanModel.residuals.interpretation}</Text>

        <Text style={styles.h2}>9. Volatility Analysis</Text>
        <Row label="Selected Model" value={result.volatility.selectedModel} />
        <Row label="Persistence" value={result.volatility.persistence?.toFixed(4) ?? "n/a"} />
        <Row label="Half-life (days)" value={result.volatility.halfLifeDays ? result.volatility.halfLifeDays.toFixed(1) : "n/a"} />
        <Text style={styles.p}>{result.volatility.interpretation}</Text>
        <SeriesLineChart
          title="Conditional Volatility Over Time (annualized %)"
          points={result.volatility.conditionalVolatility}
          color="#f59e0b"
          suffix="%"
        />
      </Page>

      {/* 10. Value at Risk Analysis (only if computed) */}
      {result.risk.varAnalysis && (
        <Page size="A4" style={styles.page}>
          <Watermark />
          <HeaderFooter result={result} />
          <Text style={styles.h2}>10. Value at Risk Analysis</Text>
          <Text style={styles.p}>
            Comprehensive Value at Risk (VaR) analysis using multiple complementary methodologies plus an intelligent
            ensemble weighting for robust tail-risk estimation.
          </Text>

          <Text style={styles.h3}>VaR 95% Confidence Level — By Method</Text>
          <View style={styles.table}>
            <View style={styles.tr}>
              <Text style={styles.th}>Method</Text>
              <Text style={styles.th}>VaR 95%</Text>
              <Text style={styles.th}>ES 95%</Text>
              <Text style={styles.th}>Lower</Text>
              <Text style={styles.th}>Upper</Text>
            </View>
            {[
              { label: "Historical", r: result.risk.varAnalysis.historical },
              { label: "Parametric (Gaussian)", r: result.risk.varAnalysis.parametric },
              { label: "Cornish-Fisher", r: result.risk.varAnalysis.cornishFisher },
              { label: "Monte Carlo", r: result.risk.varAnalysis.monteCarlo },
            ].map((row, i) => (
              <View style={styles.tr} key={i}>
                <Text style={styles.td}>{row.label}</Text>
                <Text style={styles.td}>{row.r.var95.toFixed(2)}%</Text>
                <Text style={styles.td}>{row.r.es95.toFixed(2)}%</Text>
                <Text style={styles.td}>{row.r.confidence95.lower.toFixed(2)}%</Text>
                <Text style={styles.td}>{row.r.confidence95.upper.toFixed(2)}%</Text>
              </View>
            ))}
          </View>

          <StatGrid
            title="VaR 95% Comparison Across Methods"
            items={[
              { label: "Historical", value: `${result.risk.varAnalysis.historical.var95.toFixed(2)}%` },
              { label: "Parametric", value: `${result.risk.varAnalysis.parametric.var95.toFixed(2)}%` },
              { label: "Cornish-Fisher", value: `${result.risk.varAnalysis.cornishFisher.var95.toFixed(2)}%` },
              { label: "Monte Carlo", value: `${result.risk.varAnalysis.monteCarlo.var95.toFixed(2)}%` },
              { label: "Ensemble (Recommended)", value: `${result.risk.varAnalysis.ensemble.var95.toFixed(2)}%`, highlight: true },
            ]}
          />

          <Text style={styles.h3}>Ensemble Estimate (Recommended)</Text>
          <Row label="VaR 95%" value={`${result.risk.varAnalysis.ensemble.var95.toFixed(2)}%`} />
          <Row label="VaR 99%" value={`${result.risk.varAnalysis.ensemble.var99.toFixed(2)}%`} />
          <Row label="Expected Shortfall 95%" value={`${result.risk.varAnalysis.ensemble.es95.toFixed(2)}%`} />
          <Row label="Expected Shortfall 99%" value={`${result.risk.varAnalysis.ensemble.es99.toFixed(2)}%`} />

          <Text style={styles.h3}>Model Validation (Backtesting)</Text>
          <Row label="Coverage @ 95%" value={`${(result.risk.varAnalysis.backtestResults.coverage95 * 100).toFixed(1)}%`} />
          <Row label="Coverage @ 99%" value={`${(result.risk.varAnalysis.backtestResults.coverage99 * 100).toFixed(1)}%`} />
          <Row label="Violations @ 95%" value={`${result.risk.varAnalysis.backtestResults.violations95}`} />
          <Row label="Violations @ 99%" value={`${result.risk.varAnalysis.backtestResults.violations99}`} />
          <Text style={styles.p}>{result.risk.varAnalysis.interpretation}</Text>
        </Page>
      )}

      {/* Forecast Results + Backtesting */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <HeaderFooter result={result} />
        <Text style={styles.h2}>{n(10)}. Forecast Results</Text>
        <View style={styles.table}>
          <View style={styles.tr}>
            <Text style={styles.th}>Date</Text>
            <Text style={styles.th}>Predicted</Text>
            <Text style={styles.th}>Lower</Text>
            <Text style={styles.th}>Upper</Text>
          </View>
          {result.forecast.priceForecast
            .filter((_, i) => i % Math.max(1, Math.floor(result.forecast.priceForecast.length / 12)) === 0)
            .map((f, i) => (
              <View style={styles.tr} key={i}>
                <Text style={styles.td}>{formatDate(f.date)}</Text>
                <Text style={styles.td}>{cur}{f.value.toFixed(2)}</Text>
                <Text style={styles.td}>{cur}{f.lower.toFixed(2)}</Text>
                <Text style={styles.td}>{cur}{f.upper.toFixed(2)}</Text>
              </View>
            ))}
        </View>

        <SeriesLineChart
          title="Volatility Forecast Trajectory (annualized %)"
          points={result.forecast.volatilityForecast}
          color="#dc2626"
          suffix="%"
        />

        <Text style={styles.h2}>{n(11)}. Backtesting Results</Text>
        <BacktestChart points={result.backtest.points} currency={cur} />
        <SeriesLineChart
          title="Rolling RMSE Over the Backtest Window"
          points={result.backtest.rollingRmse}
          color="#6366f1"
          suffix=""
        />
        <View style={styles.table}>
          <View style={styles.tr}>
            <Text style={styles.th}>Model</Text>
            <Text style={styles.th}>RMSE</Text>
            <Text style={styles.th}>MAE</Text>
            <Text style={styles.th}>MAPE</Text>
            <Text style={styles.th}>Dir. Acc.</Text>
          </View>
          {result.backtest.models.map((m, i) => (
            <View style={styles.tr} key={i}>
              <Text style={styles.td}>{m.name}</Text>
              <Text style={styles.td}>{m.metrics.rmse.toFixed(2)}</Text>
              <Text style={styles.td}>{m.metrics.mae.toFixed(2)}</Text>
              <Text style={styles.td}>{m.metrics.mape.toFixed(1)}%</Text>
              <Text style={styles.td}>{m.metrics.directionalAccuracy.toFixed(0)}%</Text>
            </View>
          ))}
        </View>
        <Text style={styles.p}>{result.backtest.interpretation}</Text>
        <Row label="Forecast Reliability Score" value={`${result.backtest.reliabilityScore}/100`} />
      </Page>

      {/* Risk Metrics & Technical Indicators */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <HeaderFooter result={result} />
        <Text style={styles.h2}>{n(12)}. Risk Metrics & Technical Indicators</Text>
        <Text style={styles.p}>{result.risk.interpretation}</Text>

        <Text style={styles.h3}>Risk Summary</Text>
        <Row label="Maximum Drawdown" value={`${result.risk.maxDrawdown.toFixed(2)}%`} />
        <Row label="Value at Risk (95%)" value={`${result.risk.valueAtRisk95.toFixed(2)}%`} />
        <Row label="Conditional VaR (95%)" value={`${result.risk.conditionalVaR95.toFixed(2)}%`} />
        <Row label="Sharpe Ratio" value={result.risk.sharpeRatio.toFixed(2)} />
        <Row label="Sortino Ratio" value={result.risk.sortinoRatio.toFixed(2)} />
        <Row label="Calmar Ratio" value={result.risk.calmarRatio.toFixed(2)} />
        <Row label="Annualized Volatility" value={`${result.risk.annualizedVolatility.toFixed(2)}%`} />

        <StatGrid
          title="Risk-Adjusted Return Ratios"
          items={[
            { label: "Sharpe Ratio", value: result.risk.sharpeRatio.toFixed(2), tone: result.risk.sharpeRatio >= 0 ? "positive" : "negative" },
            { label: "Sortino Ratio", value: result.risk.sortinoRatio.toFixed(2), tone: result.risk.sortinoRatio >= 0 ? "positive" : "negative" },
            { label: "Calmar Ratio", value: result.risk.calmarRatio.toFixed(2), tone: result.risk.calmarRatio >= 0 ? "positive" : "negative" },
          ]}
        />

        <Text style={styles.h3}>Technical Indicators</Text>
        <Row label="RSI (14)" value={result.indicators.rsi?.toFixed(1) ?? "n/a"} />
        <Text style={styles.small}>{result.indicators.rsiInterpretation}</Text>
        <Row label="MACD Histogram" value={result.indicators.macd?.histogram.toFixed(2) ?? "n/a"} />
        <Text style={styles.small}>{result.indicators.macdInterpretation}</Text>
        <Row label="Price vs SMA 50" value={result.indicators.priceVsSma50 ?? "n/a"} />
        <Row label="Price vs SMA 200" value={result.indicators.priceVsSma200 ?? "n/a"} />
        <Row label="Volume Trend" value={result.indicators.volumeTrend} />
        {result.indicators.bollinger && (
          <>
            <Row label="Bollinger Upper Band" value={`${cur}${result.indicators.bollinger.upper.toFixed(2)}`} />
            <Row label="Bollinger Lower Band" value={`${cur}${result.indicators.bollinger.lower.toFixed(2)}`} />
            <Row label="Bollinger %B" value={result.indicators.bollinger.percentB.toFixed(2)} />
          </>
        )}
        <Row label="ATR (14)" value={result.indicators.atr?.toFixed(2) ?? "n/a"} />
      </Page>

      {/* Major Historical Events */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <HeaderFooter result={result} />
        <Text style={styles.h2}>{n(13)}. Major Historical Events</Text>
        <Text style={styles.p}>{result.events.interpretation}</Text>
        {result.events.events.slice(0, 6).map((e, i) => (
          <View key={i} style={{ marginBottom: 6 }}>
            <Text style={styles.h3}>{formatDate(e.date)} — {e.returnPct.toFixed(1)}% ({e.classification})</Text>
            <Text style={styles.small}>Severity {e.severity}/100.{e.possibleContext ? ` Possible context: ${e.possibleContext}` : ""}</Text>
          </View>
        ))}
      </Page>

      {/* News & Media Coverage */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <HeaderFooter result={result} />
        <Text style={styles.h2}>{n(14)}. News & Media Coverage</Text>
        {result.events.newsAvailable && result.events.news.length > 0 ? (
          <>
            <Text style={styles.p}>
              {result.events.news.length} related news article{result.events.news.length === 1 ? "" : "s"} were cross-referenced
              against the price series to help explain notable moves.
            </Text>
            {result.events.news
              .slice()
              .sort((a, b) => b.relevanceScore - a.relevanceScore)
              .slice(0, 8)
              .map((article, i) => (
                <NewsCard
                  key={i}
                  headline={article.headline}
                  summary={article.summary}
                  source={article.source}
                  publishedAt={article.publishedAt}
                  sentiment={article.sentiment}
                />
              ))}
          </>
        ) : (
          <Text style={styles.p}>No matching news articles were found for this ticker over the analysed period.</Text>
        )}
      </Page>

      {/* Recommendation + Limitations */}
      <Page size="A4" style={styles.page}>
        <Watermark />
        <HeaderFooter result={result} />
        <Text style={styles.h2}>{n(15)}. Recommendation</Text>
        <Row label="Category" value={result.recommendation.category} />
        <Row label="Score" value={`${result.recommendation.score}/100`} />
        <Row label="Confidence" value={`${result.recommendation.confidence}/100`} />
        <Text style={styles.h3}>Positive Factors</Text>
        {result.recommendation.positiveFactors.map((f, i) => (
          <Text key={i} style={styles.p}>✓ {f}</Text>
        ))}
        <Text style={styles.h3}>Risk Factors</Text>
        {result.recommendation.riskFactors.map((f, i) => (
          <Text key={i} style={styles.p}>⚠ {f}</Text>
        ))}

        <Text style={styles.h2}>{n(16)}. Limitations</Text>
        <Text style={styles.p}>1. Forecasts are based on historical statistical relationships that may not persist.</Text>
        <Text style={styles.p}>2. Market conditions, regulations, and macroeconomic factors can change abruptly.</Text>
        <Text style={styles.p}>3. Unexpected events may invalidate the statistical assumptions underpinning these models.</Text>
        <Text style={styles.p}>4. No statistical model can predict genuinely unknown future information.</Text>
        <Text style={styles.p}>5. Value at Risk estimates are probabilistic and do not guarantee maximum loss bounds.</Text>
        <View style={styles.disclaimerBox}>
          <Text style={styles.disclaimerText}>{DISCLAIMER}</Text>
        </View>
      </Page>
    </Document>
  );
}

// ---------------------------------------------------------------------------
// Client-side download trigger
// ---------------------------------------------------------------------------
export async function downloadReport(result: AnalysisResult) {
  const { pdf } = await import("@react-pdf/renderer");
  const blob = await pdf(<AnalysisPdfReport result={result} />).toBlob();

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${result.ticker}_Quantitative_Report_${formatDate(new Date().toISOString())}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
} 