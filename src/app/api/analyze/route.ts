import { NextRequest, NextResponse } from "next/server";
import { runAnalysisPipeline } from "@/lib/pipeline";
import { saveAnalysis, upsertSearchHistory, updateSettings } from "@/lib/db-queries";
import type { AnalyzeRequestOptions } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let body: AnalyzeRequestOptions;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!body.ticker || typeof body.ticker !== "string") {
    return NextResponse.json({ error: "A ticker or company name is required." }, { status: 400 });
  }

  try {
    const result = await runAnalysisPipeline(body);
    let id: number | null = null;
    try {
      id = await saveAnalysis(result);
      await upsertSearchHistory(body.ticker, result.ticker, result.data.profile.name);
      await updateSettings({ lastTicker: result.ticker });
    } catch (dbErr) {
      result.warnings.push("The analysis completed but could not be saved to history.");
      console.error("Failed to persist analysis:", dbErr);
    }
    return NextResponse.json({ ...result, id: id ?? undefined });
  } catch (err) {
    console.error("Analysis pipeline failed:", err);
    return NextResponse.json(
      {
        error:
          "The analysis could not be completed. This can happen for unsupported tickers or temporary data issues. Please verify the ticker and try again.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
