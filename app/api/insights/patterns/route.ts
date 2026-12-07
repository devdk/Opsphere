import { NextResponse } from "next/server";
import { isPillarId } from "@/lib/insights/pillars";
import { refreshPatterns } from "@/lib/insights/patterns";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/insights/patterns  { pillar } -> rebuild that pillar's brief now
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { pillar?: string } | null;
  if (!isPillarId(body?.pillar)) {
    return NextResponse.json({ error: "unknown pillar" }, { status: 400 });
  }
  try {
    return NextResponse.json(await refreshPatterns(body.pillar));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
