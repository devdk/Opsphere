import { NextResponse } from "next/server";
import { corpusCounts } from "@/lib/insights/corpus";
import { listDrafts } from "@/lib/insights/drafts";
import { listPatterns } from "@/lib/insights/patterns";

export const dynamic = "force-dynamic";

// GET /api/insights -> corpus counts, pattern briefs and recent drafts
export async function GET() {
  return NextResponse.json({
    counts: corpusCounts(),
    patterns: listPatterns(),
    drafts: listDrafts(),
  });
}
