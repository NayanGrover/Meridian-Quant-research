"use client";

import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ReferenceDot,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { formatDate } from "@/lib/format";

export function downsample<T>(data: T[], maxPoints = 400): T[] {
  if (data.length <= maxPoints) return data;
  const step = Math.ceil(data.length / maxPoints);
  return data.filter((_, i) => i % step === 0 || i === data.length - 1);
}

const gridColor = "var(--border)";
const mutedColor = "var(--text-muted)";
const accent = "var(--accent)";

function tooltipStyle() {
  return { background: "var(--surface)", border: `1px solid var(--border)`, borderRadius: 10, fontSize: 12, color: "var(--text)" };
}

export interface PriceChartPoint {
  date: string;
  price?: number | null;
  forecast?: number | null;
  lower?: number | null;
  upper?: number | null;
  sma50?: number | null;
  sma200?: number | null;
}

export function PriceForecastChart({ data, currencySymbol, events }: { data: PriceChartPoint[]; currencySymbol: string; events?: { date: string; price: number; classification: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height={360}>
      <ComposedChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" tickFormatter={(d) => formatDate(d)} minTickGap={40} stroke={mutedColor} />
        <YAxis
          domain={["auto", "auto"]}
          tickFormatter={(v) => `${currencySymbol}${Number(v).toFixed(0)}`}
          stroke={mutedColor}
          width={70}
        />
        <Tooltip
          contentStyle={tooltipStyle()}
          labelFormatter={(d) => formatDate(String(d))}
          formatter={(value: unknown, name: unknown) => [`${currencySymbol}${Number(value).toFixed(2)}`, String(name)]}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area type="monotone" dataKey="upper" stroke="none" fill={accent} fillOpacity={0.08} name="Upper Bound" isAnimationActive={false} />
        <Area type="monotone" dataKey="lower" stroke="none" fill="var(--surface)" fillOpacity={1} name="Lower Bound" isAnimationActive={false} legendType="none" />
        <Line type="monotone" dataKey="price" stroke="var(--text)" strokeWidth={1.75} dot={false} name="Historical Price" isAnimationActive={false} />
        <Line type="monotone" dataKey="sma50" stroke="#f59e0b" strokeWidth={1.25} dot={false} name="SMA 50" isAnimationActive={false} />
        <Line type="monotone" dataKey="sma200" stroke="#6366f1" strokeWidth={1.25} dot={false} name="SMA 200" isAnimationActive={false} />
        <Line type="monotone" dataKey="forecast" stroke={accent} strokeWidth={2} strokeDasharray="6 3" dot={false} name="Forecast" isAnimationActive={false} />
        {events?.map((e, i) => (
          <ReferenceDot
            key={i}
            x={e.date}
            y={e.price}
            r={4}
            fill={e.classification === "Positive Extreme" ? "var(--positive)" : "var(--negative)"}
            stroke="none"
          />
        ))}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function VolatilityChart({ data, split }: { data: { date: string; historical?: number | null; forecast?: number | null }[]; split?: string }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" tickFormatter={(d) => formatDate(d)} minTickGap={40} stroke={mutedColor} />
        <YAxis tickFormatter={(v) => `${v}%`} stroke={mutedColor} width={55} />
        <Tooltip contentStyle={tooltipStyle()} labelFormatter={(d) => formatDate(String(d))} formatter={(v: unknown) => `${Number(v).toFixed(1)}%`} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {split && <ReferenceLine x={split} stroke={mutedColor} strokeDasharray="4 4" label={{ value: "Forecast →", fontSize: 10, fill: mutedColor }} />}
        <Line type="monotone" dataKey="historical" stroke="#6366f1" strokeWidth={1.75} dot={false} name="Conditional Volatility" isAnimationActive={false} />
        <Line type="monotone" dataKey="forecast" stroke={accent} strokeWidth={2} strokeDasharray="6 3" dot={false} name="Forecast Volatility" isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function SimpleLineChart({ data, dataKey = "value", color = accent, height = 220, yFormatter }: { data: { date: string; value: number | null }[]; dataKey?: string; color?: string; height?: number; yFormatter?: (v: number) => string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" tickFormatter={(d) => formatDate(d)} minTickGap={50} stroke={mutedColor} />
        <YAxis stroke={mutedColor} width={55} tickFormatter={yFormatter} />
        <Tooltip contentStyle={tooltipStyle()} labelFormatter={(d) => formatDate(String(d))} />
        <ReferenceLine y={0} stroke={gridColor} />
        <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={1.75} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function LagBarChart({ data, confidenceBand, height = 200 }: { data: { lag: number; value: number; significant: boolean }[]; confidenceBand: number; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="lag" stroke={mutedColor} tick={{ fontSize: 10 }} />
        <YAxis stroke={mutedColor} width={45} />
        <Tooltip contentStyle={tooltipStyle()} />
        <ReferenceLine y={confidenceBand} stroke={mutedColor} strokeDasharray="4 4" />
        <ReferenceLine y={-confidenceBand} stroke={mutedColor} strokeDasharray="4 4" />
        <ReferenceLine y={0} stroke={gridColor} />
        <Bar dataKey="value" isAnimationActive={false}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.significant ? accent : "var(--border)"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function HistogramChart({ bins, height = 220 }: { bins: { x0: number; x1: number; count: number }[]; height?: number }) {
  const data = bins.map((b) => ({ label: ((b.x0 + b.x1) / 2).toFixed(3), count: b.count }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" stroke={mutedColor} tick={{ fontSize: 9 }} interval={Math.ceil(data.length / 10)} />
        <YAxis stroke={mutedColor} width={40} />
        <Tooltip contentStyle={tooltipStyle()} />
        <Bar dataKey="count" fill={accent} isAnimationActive={false} radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function BacktestChart({ points, currencySymbol }: { points: { date: string; actual: number; predicted: number; lower: number; upper: number }[]; currencySymbol: string }) {
  return (
    <ResponsiveContainer width="100%" height={340}>
      <ComposedChart data={points} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" tickFormatter={(d) => formatDate(d)} minTickGap={40} stroke={mutedColor} />
        <YAxis tickFormatter={(v) => `${currencySymbol}${Number(v).toFixed(0)}`} stroke={mutedColor} width={70} />
        <Tooltip contentStyle={tooltipStyle()} labelFormatter={(d) => formatDate(String(d))} formatter={(v: unknown) => `${currencySymbol}${Number(v).toFixed(2)}`} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area type="monotone" dataKey="upper" stroke="none" fill={accent} fillOpacity={0.08} name="Upper" isAnimationActive={false} />
        <Area type="monotone" dataKey="lower" stroke="none" fill="var(--surface)" fillOpacity={1} name="Lower" isAnimationActive={false} legendType="none" />
        <Line type="monotone" dataKey="actual" stroke="var(--text)" strokeWidth={1.75} dot={false} name="Actual" isAnimationActive={false} />
        <Line type="monotone" dataKey="predicted" stroke={accent} strokeWidth={1.75} strokeDasharray="5 3" dot={false} name="Predicted" isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function ScatterLikeChart() {
  return null;
}
