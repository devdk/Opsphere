import { NextResponse } from "next/server";
import { runScheduledDraft } from "@/lib/insights/review";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/insights/run -> the daily job, with its pending-draft and 40-hour rules
export async function POST() {
  try {
    return NextResponse.json(await runScheduledDraft());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
