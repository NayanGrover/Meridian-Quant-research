import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getAnalysisById } from "@/lib/db-queries";
import { AnalysisPdfReport } from "@/lib/pdf-report";
import type { AnalysisResult } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const row = await getAnalysisById(Number(id));
  if (!row) return NextResponse.json({ error: "Analysis not found." }, { status: 404 });
  const result = row.resultJson as AnalysisResult;

  try {
    const buffer = await renderToBuffer(<AnalysisPdfReport result={result} />);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${result.ticker}-quant-research-report.pdf"`,
      },
    });
  } catch (err) {
    console.error("PDF generation failed:", err);
    return NextResponse.json({ error: "Report generation failed. Please try again." }, { status: 500 });
  }
}
