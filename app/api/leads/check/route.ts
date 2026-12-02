import { NextResponse } from "next/server";
import {
  checkLead,
  ChHttpError,
  type ChResult,
} from "@/lib/companies-house";
import { countUncheckedUk, saveChCheck, uncheckedUkLeads } from "@/lib/leads";

export const dynamic = "force-dynamic";

const BATCH = 25;
const CONCURRENCY = 4;

// POST /api/leads/check: classifies up to 25 unchecked UK leads against
// Companies House. Call it repeatedly until `remaining` is 0.
export async function POST() {
  const apiKey = process.env.COMPANIES_HOUSE_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "COMPANIES_HOUSE_API_KEY is not set" },
      { status: 400 }
    );
  }

  const queue = uncheckedUkLeads(BATCH);
  const results: Record<ChResult, number> = {
    company: 0,
    review: 0,
    inactive: 0,
    not_found: 0,
  };
  let checked = 0;
  let failed = 0;
  let next = 0;
  let rateLimited = false;

  async function worker() {
    while (!rateLimited && next < queue.length) {
      const lead = queue[next++];
      try {
        const check = await checkLead(
          { name: lead.name, website: lead.website, location: lead.location },
          apiKey!
        );
        saveChCheck(lead.id, check);
        results[check.result]++;
        checked++;
      } catch (e) {
        failed++;
        if (e instanceof ChHttpError && e.status === 429) rateLimited = true;
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  return NextResponse.json({
    checked,
    failed,
    remaining: countUncheckedUk(),
    rateLimited,
    results,
  });
}
