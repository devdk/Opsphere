import { NextResponse } from "next/server";
import {
  importListings,
  parseListings,
  REGIONS,
  type Region,
} from "@/lib/leads";

export const dynamic = "force-dynamic";

// POST /api/leads/import  { region: "UK" | "India", listings: [...] }
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    region?: unknown;
    listings?: unknown;
  } | null;

  if (!body || !REGIONS.includes(body.region as Region)) {
    return NextResponse.json(
      { error: "region must be UK or India" },
      { status: 400 }
    );
  }
  if (!Array.isArray(body.listings)) {
    return NextResponse.json(
      { error: "listings must be an array" },
      { status: 400 }
    );
  }

  const { listings, skipped } = parseListings(body.listings);
  const { inserted, updated } = importListings(listings, body.region as Region);
  return NextResponse.json({ inserted, updated, skipped });
}
