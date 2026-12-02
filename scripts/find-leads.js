/*
 * Find leads with the external google-maps-scraper-kit and import them.
 *   npm run leads:find -- "digital marketing agency" --city "Manchester, UK" --country gb --limit 20
 * Import a file an earlier run saved, without scraping again:
 *   npm run leads:find -- --import data/imports/<file>.json --country gb
 * The kit runs as a separate program (cwd = MAPS_KIT_DIR); only its JSON
 * output crosses into Opsphere. Requires the Next server running.
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const envFile = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const REGIONS = { gb: "UK", in: "India" };

function fail(msg) {
  console.error(`leads:find: ${msg}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const countryAt = args.indexOf("--country");
const country = countryAt >= 0 ? args[countryAt + 1] : undefined;
if (!country || !REGIONS[country]) {
  fail('--country is required and must be "gb" or "in" (it picks the region and the Google ranking)');
}
const appUrl = process.env.APP_URL || "http://localhost:3000";

/** Runs the kit and returns the path of the JSON it wrote. */
function scrape() {
  const keyword = args.find((a) => !a.startsWith("-"));
  if (!keyword) fail("a search keyword is required");

  const kitDir = process.env.MAPS_KIT_DIR;
  if (!kitDir) fail("MAPS_KIT_DIR is not set. Point it at your google-maps-scraper-kit checkout.");
  const python = process.env.MAPS_KIT_PYTHON || "python3";

  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const slug = keyword.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const outFile = path.resolve("data", "imports", `${stamp}-${slug || "leads"}.json`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });

  const run = spawnSync(
    python,
    [
      "scripts/scrape.py",
      ...args,
      "--fields", "title,phone,emails,website,category,address,review_rating,review_count,place_id",
      "--tech",
      "--verify-emails",
      "--json",
      "--out", outFile,
    ],
    { cwd: kitDir, stdio: "inherit" }
  );
  if (run.error) fail(`could not start ${python}: ${run.error.message}`);
  if (run.status !== 0) process.exit(run.status ?? 1);
  return outFile;
}

const importAt = args.indexOf("--import");
let file;
if (importAt >= 0) {
  const given = args[importAt + 1];
  if (!given || given.startsWith("-")) fail("--import needs the path of a saved JSON file");
  file = path.resolve(given);
  if (!fs.existsSync(file)) fail(`no such file: ${file}`);
} else {
  file = scrape();
}

(async () => {
  try {
    const listings = JSON.parse(fs.readFileSync(file, "utf8"));
    const res = await fetch(`${appUrl}/api/leads/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ region: REGIONS[country], listings }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`);
    console.log(`Imported ${d.inserted} new, ${d.updated} updated, ${d.skipped} skipped (from ${file})`);
  } catch (e) {
    console.error(`Import failed: ${e.message}.`);
    console.error(`Retry without scraping: npm run leads:find -- --import "${file}" --country ${country}`);
    process.exit(1);
  }
  if (REGIONS[country] === "UK") await checkCompaniesHouse();
})();

/** UK only: PECR lets us cold-email limited companies and LLPs, not sole traders. */
async function checkCompaniesHouse() {
  const total = { company: 0, review: 0, not_found: 0, inactive: 0, failed: 0 };
  try {
    for (;;) {
      const res = await fetch(`${appUrl}/api/leads/check`, { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (res.status === 400) {
        console.error(d.error || "Companies House check is not configured");
        console.error("Get a free key at https://developer.company-information.service.gov.uk and set COMPANIES_HOUSE_API_KEY in .env.local");
        return;
      }
      if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`);
      for (const k of Object.keys(d.results)) total[k] += d.results[k];
      total.failed += d.failed;
      if (d.rateLimited) {
        console.error("Companies House rate limit reached (600 requests per 5 minutes). Re-run the import in a few minutes to check the rest.");
        break;
      }
      if (d.remaining === 0 || d.checked === 0) break;
    }
  } catch (e) {
    console.error(`Companies House check failed: ${e.message}. Re-run the import to retry the unchecked leads.`);
    return;
  }
  console.log(`Companies House: ${total.company} companies, ${total.review} to review, ${total.not_found} not companies, ${total.inactive} closed (${total.failed} failed)`);
}
