import { NextResponse } from "next/server";
import { writeAbout } from "@/lib/insights/review";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/insights/write  { topic } -> researched draft, sent for review
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { topic?: string } | null;
  const topic = body?.topic?.trim() ?? "";
  if (topic.length < 3) {
    return NextResponse.json({ error: "give a few keywords" }, { status: 400 });
  }
  try {
    return NextResponse.json(await writeAbout(topic.slice(0, 200)));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
