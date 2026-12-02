import { db, initSchema, type Lead } from "@/lib/db";
import type { ChCheck } from "@/lib/companies-house";

export type Region = "UK" | "India";

export const REGIONS: readonly Region[] = ["UK", "India"];

export interface MapsListing {
  place_id: string;
  title: string;
  phone: string | null;
  emails: string | null;
  website: string | null;
  category: string | null;
  address: string | null;
  review_rating: number | null;
  review_count: number | null;
  cms: string | null;
  linkedin: string | null;
}

function text(v: unknown): string | null {
  if (typeof v === "number") return String(v);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Scraped links are rendered as hrefs on the Leads page, so a javascript: or
// other non-web URL must never get through.
function webUrl(v: unknown): string | null {
  const t = text(v);
  return t && /^https?:\/\//i.test(t) ? t : null;
}

// Google's address starts with the business name ("Embryo, 4 Jordan St, ...").
function withoutName(address: string | null, title: string): string | null {
  const prefix = `${title}, `;
  return address?.startsWith(prefix) ? address.slice(prefix.length) : address;
}

/** Boundary for the scraper kit's JSON: validates and normalises each row. */
export function parseListings(input: unknown): {
  listings: MapsListing[];
  skipped: number;
} {
  if (!Array.isArray(input)) throw new Error("listings must be an array");
  const listings: MapsListing[] = [];
  let skipped = 0;
  for (const row of input) {
    const r = (row && typeof row === "object" ? row : {}) as Record<
      string,
      unknown
    >;
    const placeId = typeof r.place_id === "string" ? text(r.place_id) : null;
    const title = typeof r.title === "string" ? text(r.title) : null;
    if (!placeId || !title) {
      skipped++;
      continue;
    }
    const count = num(r.review_count);
    listings.push({
      place_id: placeId,
      title,
      phone: text(r.phone),
      emails: text(r.emails),
      website: webUrl(r.website),
      category: text(r.category),
      address: withoutName(text(r.address), title),
      review_rating: num(r.review_rating),
      review_count: count === null ? null : Math.trunc(count),
      cms: text(r.cms),
      linkedin: webUrl(r.linkedin),
    });
  }
  return { listings, skipped };
}

// status, email_subject, email_body, sent_at and created_at are deliberately
// absent from the UPDATE: re-scraping must not clobber outreach progress.
const UPSERT = `
  INSERT INTO leads
    (name, location, website, email, agency_type, phone, cms, linkedin,
     rating, review_count, region, source, place_id)
  VALUES
    (@name, @location, @website, @email, @agency_type, @phone, @cms, @linkedin,
     @rating, @review_count, @region, 'google_maps', @place_id)
  ON CONFLICT(place_id) DO UPDATE SET
    name         = COALESCE(excluded.name, leads.name),
    location     = COALESCE(excluded.location, leads.location),
    website      = COALESCE(excluded.website, leads.website),
    email        = COALESCE(excluded.email, leads.email),
    agency_type  = COALESCE(excluded.agency_type, leads.agency_type),
    phone        = COALESCE(excluded.phone, leads.phone),
    cms          = COALESCE(excluded.cms, leads.cms),
    linkedin     = COALESCE(excluded.linkedin, leads.linkedin),
    rating       = COALESCE(excluded.rating, leads.rating),
    review_count = COALESCE(excluded.review_count, leads.review_count),
    region       = COALESCE(excluded.region, leads.region),
    source       = COALESCE(excluded.source, leads.source)
`;

function countLeads(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM leads").get() as { n: number })
    .n;
}

export function importListings(
  listings: MapsListing[],
  region: Region
): { inserted: number; updated: number } {
  initSchema();
  const stmt = db.prepare(UPSERT);
  return db.transaction(() => {
    const before = countLeads();
    for (const l of listings) {
      stmt.run({
        name: l.title,
        location: l.address,
        website: l.website,
        email: l.emails?.split(",")[0].trim() || null,
        agency_type: l.category,
        phone: l.phone,
        cms: l.cms,
        linkedin: l.linkedin,
        rating: l.review_rating,
        review_count: l.review_count,
        region,
        place_id: l.place_id,
      });
    }
    const inserted = countLeads() - before;
    return { inserted, updated: listings.length - inserted };
  })();
}

export function listLeadsWithLinkedin(): Lead[] {
  initSchema();
  return db
    .prepare(
      "SELECT * FROM leads WHERE linkedin IS NOT NULL ORDER BY datetime(created_at) DESC, id DESC"
    )
    .all() as Lead[];
}

export function listLeads(): Lead[] {
  initSchema();
  return db
    .prepare("SELECT * FROM leads ORDER BY datetime(created_at) DESC, id DESC")
    .all() as Lead[];
}

export function uncheckedUkLeads(
  limit: number
): { id: number; name: string; website: string | null; location: string | null }[] {
  initSchema();
  return db
    .prepare(
      `SELECT id, name, website, location FROM leads
       WHERE region = 'UK' AND ch_checked_at IS NULL
       ORDER BY id LIMIT ?`
    )
    .all(limit) as {
    id: number;
    name: string;
    website: string | null;
    location: string | null;
  }[];
}

export function countUncheckedUk(): number {
  initSchema();
  return (
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM leads WHERE region = 'UK' AND ch_checked_at IS NULL"
      )
      .get() as { n: number }
  ).n;
}

export function saveChCheck(id: number, check: ChCheck): void {
  const c = check.company;
  db.prepare(
    `UPDATE leads SET ch_result = ?, ch_number = ?, ch_name = ?, ch_type = ?,
       ch_status = ?, ch_via = ?, ch_checked_at = datetime('now')
     WHERE id = ?`
  ).run(
    check.result,
    c?.number ?? null,
    c?.name ?? null,
    c?.type ?? null,
    c?.status ?? null,
    check.via,
    id
  );
}
