import { NextRequest, NextResponse } from "next/server";
import { getAnalysisById, deleteAnalysisById } from "@/lib/db-queries";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    const row = await getAnalysisById(Number(id));
    if (!row) return NextResponse.json({ error: "Analysis not found." }, { status: 404 });
    const result = row.resultJson as Record<string, unknown>;
    return NextResponse.json({ ...result, id: row.id });
  } catch {
    return NextResponse.json({ error: "Could not load analysis." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    await deleteAnalysisById(Number(id));
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Could not delete analysis." }, { status: 500 });
  }
}
