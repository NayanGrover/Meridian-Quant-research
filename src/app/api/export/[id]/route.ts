import { NextRequest, NextResponse } from "next/server";
import { getAnalysisById } from "@/lib/db-queries";
import type { AnalysisResult } from "@/lib/types";

function toCsv(result: AnalysisResult): string {
  const lines: string[] = [];
  lines.push("Section,Field,Value");
  lines.push(`Overview,Ticker,${result.ticker}`);
  lines.push(`Overview,Company,${result.data.profile.name}`);
  lines.push(`Overview,Currency,${result.data.profile.currency}`);
  lines.push(`Overview,Recommendation,${result.recommendation.category}`);
  lines.push(`Overview,Recommendation Score,${result.recommendation.score}`);
  lines.push(`Overview,Mean Model,${result.meanModel.selectedModel}`);
  lines.push(`Overview,Volatility Model,${result.volatility.selectedModel}`);
  lines.push("");
  lines.push("Forecast Date,Predicted Price,Lower Bound,Upper Bound");
  for (const p of result.forecast.priceForecast) {
    lines.push(`${p.date},${p.value.toFixed(4)},${p.lower.toFixed(4)},${p.upper.toFixed(4)}`);
  }
  lines.push("");
  lines.push("Historical Date,Adjusted Close,Volume");
  for (const b of result.data.bars) {
    lines.push(`${b.date},${b.adjClose},${b.volume}`);
  }
  return lines.join("\n");
}

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const format = req.nextUrl.searchParams.get("format") ?? "json";
  const row = await getAnalysisById(Number(id));
  if (!row) return NextResponse.json({ error: "Analysis not found." }, { status: 404 });
  const result = row.resultJson as AnalysisResult;

  if (format === "csv") {
    return new NextResponse(toCsv(result), {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="${result.ticker}-analysis.csv"`,
      },
    });
  }

  return new NextResponse(JSON.stringify(result, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${result.ticker}-analysis.json"`,
    },
  });
}
