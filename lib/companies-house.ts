// No `@/` imports and only erasable TypeScript, so a plain node script can load
// this file with `node --experimental-strip-types`.

export type ChResult = "company" | "review" | "inactive" | "not_found";

export interface ChCompany {
  number: string;
  name: string;
  type: string;
  status: string;
  postcode: string | null;
}

export interface ChCheck {
  result: ChResult;
  via: "website" | "name" | null;
  company: ChCompany | null;
}

export interface LeadFacts {
  name: string;
  website: string | null;
  location: string | null;
}

// Cold B2B email is allowed to these; anything else needs prior consent.
export const CORPORATE_TYPES: ReadonlySet<string> = new Set([
  "ltd",
  "plc",
  "llp",
  "private-unlimited",
  "private-unlimited-nsc",
  "private-limited-guarant-nsc",
  "private-limited-guarant-nsc-limited-exemption",
  "private-limited-shares-section-30-exemption",
  "scottish-partnership",
]);

const GENERIC: ReadonlySet<string> = new Set([
  "digital", "media", "marketing", "agency", "design", "designs", "web",
  "website", "websites", "services", "solutions", "group", "studio", "studios",
  "creative", "consulting", "consultancy", "consultants", "global",
  "international", "online", "social", "management", "holdings", "ventures",
  "partners", "company", "enterprises", "technologies", "tech", "systems",
  "england", "london", "manchester",
]);

const API = "https://api.company-information.service.gov.uk";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const SITE_PATHS = ["", "contact", "contact-us", "privacy-policy", "terms"];
const NUMBER_RE =
  /(?:company|registered|registration|reg\.?)[^<>\n]{0,80}?\b((?:SC|NI|OC|SO|NC)?\s?\d{6,8})\b/gi;
// Group 1 is the district ("M14"), group 2 the area ("M").
const POSTCODE_RE = /\b(([A-Z]{1,2})[0-9][0-9A-Z]?)\s*[0-9][A-Z]{2}\b/i;

export class ChHttpError extends Error {
  status: number;
  constructor(status: number, url: string) {
    super(`Companies House HTTP ${status} for ${url}`);
    this.status = status;
  }
}

export function cleanName(title: string): string {
  const cut = title.search(/ \| | - | – |\(/);
  return (cut >= 0 ? title.slice(0, cut) : title).trim();
}

export function normalizeName(s: string): string {
  const tokens = s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t !== "" && !["limited", "ltd", "llp", "plc"].includes(t));
  if (tokens[0] === "the") tokens.shift();
  return tokens.join(" ");
}

/** "M14 7WB" -> "M" */
export function postcodeArea(text: string): string | null {
  const m = POSTCODE_RE.exec(text);
  return m ? m[2].toUpperCase() : null;
}

/** "M14 7WB" -> "M14" */
export function postcodeDistrict(text: string): string | null {
  const m = POSTCODE_RE.exec(text);
  return m ? m[1].toUpperCase() : null;
}

export function sharesDistinctiveToken(
  companyName: string,
  lead: LeadFacts
): boolean {
  const tokens = normalizeName(companyName)
    .split(" ")
    .filter((t) => t.length >= 4 && !GENERIC.has(t));
  const leadWords = new Set(normalizeName(lead.name).split(" "));
  let host = "";
  if (lead.website) {
    try {
      host = new URL(lead.website).hostname.toLowerCase();
    } catch {}
  }
  return tokens.some((t) => leadWords.has(t) || (host !== "" && host.includes(t)));
}

function samePostcode(
  lead: LeadFacts,
  c: ChCompany,
  part: (text: string) => string | null
): boolean {
  const a = lead.location ? part(lead.location) : null;
  const b = c.postcode ? part(c.postcode) : null;
  return a !== null && a === b;
}

export function classifyByNumber(lead: LeadFacts, c: ChCompany): ChCheck {
  const check = (result: ChResult): ChCheck => ({ result, via: "website", company: c });
  if (c.status !== "active") return check("inactive");
  if (!CORPORATE_TYPES.has(c.type)) return check("review");
  // The number may be a web designer's footer credit on a sole trader's site.
  // A whole area ("M") is too broad to rule that out, so require the district.
  const near = samePostcode(lead, c, postcodeDistrict);
  if (near || sharesDistinctiveToken(c.name, lead)) return check("company");
  return check("review");
}

export function classifyByName(lead: LeadFacts, candidates: ChCompany[]): ChCheck {
  const wanted = normalizeName(cleanName(lead.name));
  const active = candidates.filter(
    (c) => normalizeName(c.name) === wanted && c.status === "active"
  );
  if (active.length === 0) return { result: "not_found", via: null, company: null };
  const [first] = active;
  const sure =
    active.length === 1 &&
    CORPORATE_TYPES.has(first.type) &&
    samePostcode(lead, first, postcodeArea);
  return { result: sure ? "company" : "review", via: "name", company: first };
}

function pageText(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ");
}

function normalizeNumber(raw: string): string {
  const n = raw.replace(/\s+/g, "").toUpperCase();
  return /^\d+$/.test(n) ? n.padStart(8, "0") : n;
}

export async function findCompanyNumber(website: string): Promise<string | null> {
  let origin: string;
  try {
    origin = new URL(website).origin;
  } catch {
    return null;
  }
  for (const p of SITE_PATHS) {
    let html: string;
    try {
      const res = await fetch(`${origin}/${p}`, {
        redirect: "follow",
        headers: { "User-Agent": BROWSER_UA },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) continue;
      html = await res.text();
    } catch {
      continue;
    }
    for (const m of pageText(html).matchAll(NUMBER_RE)) {
      return normalizeNumber(m[1]);
    }
  }
  return null;
}

function chGet(url: string, apiKey: string): Promise<Response> {
  return fetch(url, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
    },
  });
}

export async function getCompany(
  number: string,
  apiKey: string
): Promise<ChCompany | null> {
  const url = `${API}/company/${encodeURIComponent(number)}`;
  const res = await chGet(url, apiKey);
  if (res.status === 404) return null;
  if (!res.ok) throw new ChHttpError(res.status, url);
  const d = await res.json();
  return {
    number,
    name: d.company_name,
    type: d.type,
    status: d.company_status,
    postcode: d.registered_office_address?.postal_code ?? null,
  };
}

interface SearchItem {
  title: string;
  company_number: string;
  company_type: string;
  company_status: string;
  address?: { postal_code?: string };
  address_snippet?: string;
}

export async function searchCompanies(
  q: string,
  apiKey: string
): Promise<ChCompany[]> {
  const url = `${API}/search/companies?q=${encodeURIComponent(q)}&items_per_page=20`;
  const res = await chGet(url, apiKey);
  if (!res.ok) throw new ChHttpError(res.status, url);
  const d = await res.json();
  return ((d.items ?? []) as SearchItem[]).map((i) => ({
    number: i.company_number,
    name: i.title,
    type: i.company_type,
    status: i.company_status,
    postcode:
      i.address?.postal_code ??
      (i.address_snippet ? POSTCODE_RE.exec(i.address_snippet)?.[0] ?? null : null),
  }));
}

export async function checkLead(lead: LeadFacts, apiKey: string): Promise<ChCheck> {
  if (lead.website) {
    const number = await findCompanyNumber(lead.website);
    if (number) {
      const company = await getCompany(number, apiKey);
      if (company) return classifyByNumber(lead, company);
    }
  }
  return classifyByName(lead, await searchCompanies(cleanName(lead.name), apiKey));
}
