import { NextRequest, NextResponse } from "next/server";
import { addWatchlistItem, listWatchlist, removeWatchlistItem } from "@/lib/db-queries";

export async function GET() {
  try {
    const items = await listWatchlist();
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ items: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const item = await addWatchlistItem({
      ticker: body.ticker,
      companyName: body.companyName ?? body.ticker,
      exchange: body.exchange,
      currency: body.currency,
      groupName: body.groupName || "General",
    });
    return NextResponse.json({ item });
  } catch {
    return NextResponse.json({ error: "Could not add to watchlist." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  try {
    await removeWatchlistItem(Number(id));
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Could not remove item." }, { status: 500 });
  }
}
