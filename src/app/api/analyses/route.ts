import { NextRequest, NextResponse } from "next/server";
import { listAnalyses, deleteAnalysisById } from "@/lib/db-queries";

export async function GET() {
  try {
    const rows = await listAnalyses(100);
    return NextResponse.json({ analyses: rows });
  } catch (err) {
    return NextResponse.json({ analyses: [], error: "Could not load history." }, { status: 200 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  try {
    await deleteAnalysisById(Number(id));
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Could not delete analysis." }, { status: 500 });
  }
}
