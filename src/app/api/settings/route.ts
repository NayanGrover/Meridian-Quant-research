import { NextRequest, NextResponse } from "next/server";
import { getSettings, updateSettings } from "@/lib/db-queries";

export async function GET() {
  try {
    const settings = await getSettings();
    return NextResponse.json({ settings });
  } catch {
    return NextResponse.json({ settings: null });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const patch = await req.json();
    const settings = await updateSettings(patch);
    return NextResponse.json({ settings });
  } catch {
    return NextResponse.json({ error: "Could not update settings." }, { status: 500 });
  }
}
