/*
 * Find leads with the external google-maps-scraper-kit and import them.
 *   npm run leads:find -- "digital marketing agency" --city "Manchester, UK" --country gb --limit 20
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
const keyword = args.find((a) => !a.startsWith("-"));
if (!keyword) fail("a search keyword is required");

const kitDir = process.env.MAPS_KIT_DIR;
if (!kitDir) fail("MAPS_KIT_DIR is not set. Point it at your google-maps-scraper-kit checkout.");
const python = process.env.MAPS_KIT_PYTHON || "python3";
const appUrl = process.env.APP_URL || "http://localhost:3000";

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

(async () => {
  try {
    const listings = JSON.parse(fs.readFileSync(outFile, "utf8"));
    const res = await fetch(`${appUrl}/api/leads/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ region: REGIONS[country], listings }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`);
    console.log(`Imported ${d.inserted} new, ${d.updated} updated, ${d.skipped} skipped (saved ${outFile})`);
  } catch (e) {
    console.error(`Import failed: ${e.message}. Scraped data is saved at ${outFile}`);
    process.exit(1);
  }
})();
