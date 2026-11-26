import { NextRequest, NextResponse } from "next/server";
import { searchTicker } from "@/lib/data-provider";
import { getRecentSearches } from "@/lib/db-queries";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!q) {
    try {
      const recent = await getRecentSearches(8);
      return NextResponse.json({ results: [], recent });
    } catch {
      return NextResponse.json({ results: [], recent: [] });
    }
  }
  try {
    const results = await searchTicker(q);
    return NextResponse.json({ results, recent: [] });
  } catch {
    return NextResponse.json({ results: [], recent: [], error: "Search is temporarily unavailable." });
  }
}
