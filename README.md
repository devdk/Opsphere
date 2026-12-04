<div align="center">

# ⬤ Opsphere

**One dashboard that runs the business side of a dev agency — AI content,
scheduled publishing, lead gen and outreach.**

Built by DK @ **Mirasphere Digital** · Gurgaon ·
serving UK & Indian clients (WordPress · Elementor · Shopify · React · SEO)

`Next.js 14` · `TypeScript` · `SQLite` · `Gemini` · `LinkedIn API` · `Instagram Graph API`

</div>

---

## What it does

| Module | Status | What you get |
|---|---|---|
| 📸 **Instagram studio** | ✅ Live | Topic → 6-slide branded carousel (AI copy + AI background), rendered at 1080×1350, one-click **publish or schedule** to Instagram |
| 💼 **LinkedIn pipeline** | ✅ Live | Topic → live-web research brief → drafted post → image → publish (text or image posts), OAuth built in |
| ⏰ **Tasks & automation** | ✅ Live | Cron-driven content generation (e.g. "carousel every weekday 7am IST"), run history, in-app + email notifications |
| 🛡️ **Token lifecycle** | ✅ Live | Daily expiry check, warnings 10 days out, Meta token **auto-refresh** |
| 💬 **Command chat** | ✅ Live | Gemini assistant that runs dashboard actions and debugs the app itself |
| 🎯 **Leads** | 🚧 Started | Google Maps scrape via an external kit, de-duplicated import, Leads table (Hunter.io enrichment to come) |
| ✉️ **Outreach** | 🔜 Phase 4 | AI-personalised cold email drafting, review queue, capped sending |

## Quick start

```bash
npm install            # needs a C/C++ toolchain for better-sqlite3 (see below)
cp .env.local.example .env.local   # fill in your keys
npm run db:init        # create + seed the SQLite database
npm run dev            # dashboard on http://localhost:3000
npm run scheduler      # (separate terminal) cron runner for recurring tasks
```

`npm run scheduler` also starts the in-server jobs (scheduled publishing and
the daily token check) and restarts them within 5 minutes of a dev-server
restart. Without it, POST `http://localhost:3000/api/init` after each server
start. Opening the dashboard does not start them.

### Native module prerequisites

`better-sqlite3` and (optional) `canvas` compile natively:

- **Windows** — Visual Studio Build Tools, "Desktop development with C++"
- **macOS** — `xcode-select --install`
- **Debian/Ubuntu** — `sudo apt-get install -y build-essential`

## Configuration (`.env.local`)

| Key | Needed for |
|---|---|
| `GEMINI_API_KEY` | All AI generation (copy, research, chat) |
| `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` | One-time OAuth at `/api/linkedin/auth` |
| `LINKEDIN_ACCESS_TOKEN` / `LINKEDIN_PERSON_URN` | LinkedIn publishing |
| `META_USER_ID` / `META_ACCESS_TOKEN` | Instagram publishing |
| `META_APP_ID` / `META_APP_SECRET` | *Optional:* Meta token auto-refresh + exact expiry tracking |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_UPLOAD_PRESET` | Public image URLs for the Instagram Graph API |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` / `PREVIEW_EMAIL` | Notification + (Phase 4) outreach email |
| `HUNTER_API_KEY` | (Phase 3) lead email enrichment |
| `IMAGE_API_URL` / `META_GRAPH_VERSION` | Optional overrides |

Step-by-step account setup (Meta app, long-lived tokens, Cloudinary unsigned
preset): **[PHASE1-SETUP.md](PHASE1-SETUP.md)** · Manual checklist:
**[DK-TODO.md](DK-TODO.md)**

## How publishing works

**Instagram** — slides render client-side on canvas (exactly what you preview
is what ships), get saved server-side, uploaded to Cloudinary for public URLs,
then pushed through the Graph API container flow (item containers → carousel
container → publish), with status polling at each step.

**LinkedIn** — text posts via `ugcPosts`; image posts via
`registerUpload → upload → ugcPost`.

**Scheduling** — mark a post *approved* with a time (or use the Schedule
button on a carousel). An in-server cron checks every 5 minutes, publishes via
the same code path as the button, retries up to 3× on failure, then
unschedules and emails you rather than failing silently.

**Tokens** — LinkedIn and Meta tokens last ~60 days. A daily 9am IST job
warns 10 days before expiry; with `META_APP_ID`/`META_APP_SECRET` set, the
Meta token refreshes itself.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on :3000 |
| `npm run build` / `start` | Production build / serve |
| `npm run db:init` | Create + seed SQLite (`data/leads.db`) |
| `npm run scheduler` | Standalone cron runner for Tasks-page jobs |
| `npm run seed` | Seed sample data |
| `npm run telegram:chat-id` | Print your Telegram chat id (after sending the bot `/start`) |
| `npm run leads:find -- "<keyword>" --city "<city>" --country gb` | Scrape Google Maps and import leads |

## Finding leads

Leads come from [google-maps-scraper-kit](https://github.com/Mahanaicoach/google-maps-scraper-kit), a separate local scraper.

1. Clone the kit and start its engine: `python scripts/engine.py start` (the port comes from the kit's own `.env`).
2. In `.env.local`, set `MAPS_KIT_DIR` to the kit's folder, and `MAPS_KIT_PYTHON` if `python3` is not your interpreter.
3. With Opsphere running, scrape and import:

```
npm run leads:find -- "digital marketing agency" --city "Manchester, UK" --country gb --limit 20
```

`--country` is required (`gb` for UK, `in` for India). Without it the kit ranks results for your IP's country. Results are de-duplicated by Google `place_id`, and re-running a search never overwrites a lead's status or drafted email. The raw JSON is kept in `data/imports/` (git-ignored, it holds emails and phones). To import a saved file again without scraping, run `npm run leads:find -- --import data/imports/<file>.json --country gb`.

UK leads are then checked against Companies House, because the Privacy and Electronic Communications Regulations (PECR) let you cold-email limited companies and LLPs (with your identity and an opt-out), but sole traders need their consent first. Set `COMPANIES_HOUSE_API_KEY` (free at https://developer.company-information.service.gov.uk) and the import runs the check by itself. Each lead gets one of four results, shown in the "Can email" column. `company` (Yes) is an active limited company, PLC or LLP matched with confidence. `review` (Check) is a possible match that Opsphere is not sure of, such as a different postcode or an unusual company type, so confirm it yourself on Companies House before emailing. `not_found` (No) means no active company has that name, which usually means a sole trader or partnership, so phone instead. `inactive` (No (closed)) means the company is dissolved or otherwise not active. Only `company` leads should receive cold email.

Opsphere runs the kit as a separate program and copies none of its AGPL-licensed code. Scraping Google Maps breaks Google's terms of service, so keep runs small.

## LinkedIn insights and Telegram review

Opsphere writes a researched LinkedIn post about every second day on four topics (cybersecurity, LLMs, AI-native software, cybernetics) and sends it to you on Telegram. You approve, rewrite or skip it from your phone. Approving posts it to your own LinkedIn account.

How it works:

- **Learning what works.** Save LinkedIn posts that did well, on the Insights page or with `/save` in Telegram. Opsphere cannot fetch LinkedIn itself, so you paste them. With 5 new posts in a topic (or the Refresh button) it rebuilds a short brief of the hooks, structures and angles that work, plus length and hashtag stats. Posts with reactions and comments weigh more. The brief paraphrases and never quotes more than 8 words of anyone's post.
- **Research.** The daily 08:00 IST job reads the topic's RSS feeds (Hacker News when they are dry), picks a story that has not been used, reads the article and writes the post with the brief, a format and a tone. Format and tone never repeat from the last two drafts. Your facts for the writer come from the `engage_about` setting, and it may not invent any others.
- **The gap rule.** The job runs daily but only drafts when no draft is waiting for review and the newest non-skipped draft is at least 40 hours old.
- **Review.** Each draft shows its source, format, tone and any lint problems (length, filler words, dashes, emojis, hashtags). Buttons: Approve & post, Rewrite (same story, new format and tone), Skip. Reply to the message with your own text to replace the draft.

Telegram commands: `/write <keywords>` (researched draft on demand), `/save <post url>` followed by the post text and optional `reactions: N comments: N` lines, `/help`. The Insights page has the same "Write about" and save forms.

### Telegram setup

1. In Telegram, message **@BotFather**, send `/newbot` and follow the steps. Copy the token it gives you.
2. Put it in `.env.local` as `TELEGRAM_BOT_TOKEN`.
3. Open your new bot in Telegram and send it `/start`.
4. Run `npm run telegram:chat-id`. It prints `TELEGRAM_CHAT_ID=<number>`. Put that line in `.env.local` too.
5. Restart the dev server and POST `http://localhost:3000/api/init` (or run `npm run scheduler`, which does it). The bot starts polling.

Opsphere uses long polling, so it needs no public URL and nothing should expose it to the internet. It only answers the chat in `TELEGRAM_CHAT_ID` and ignores everyone else. Without the two Telegram variables, a new draft is announced by email with a link to the Insights page.

## Project structure

```
app/
  page.tsx               Dashboard (stats overview)
  instagram/ linkedin/   Content studios
  tasks/ messages/       Automation + notification centre
  chat/                  Command chat (Gemini, streaming, action blocks)
  settings/              Integrations (live connectivity tests), brand, tone
  api/                   posts, tasks, messages, settings, linkedin OAuth,
                         chat, health, debug, init
components/              CarouselStudio, PostComposer, Sidebar, Topbar, MicButton
lib/
  db.ts                  SQLite schema + typed helpers
  gemini.ts              Gemini wrapper (text / JSON / grounded search / stream)
  publish.ts             Shared publish logic (button + cron use the same path)
  meta.ts  linkedin.ts   Platform APIs
  imagehost.ts           Cloudinary unsigned uploads
  scheduler.ts tokens.ts In-server cron + token lifecycle
  tasks.ts notify.ts     Task runner + notifications (in-app & email)
  telegram.ts            Telegram Bot API client + long-poll loop
  insights/              LinkedIn insights: corpus, patterns, research, writer, drafts, review bot
scripts/scheduler.js     Standalone cron process for recurring generation
data/                    SQLite database (git-ignored)
```

## Security notes

- `.env.local`, the database and generated images are **git-ignored** — never
  commit real keys.
- This app has **no authentication**: it is designed to run locally.
  Do not expose it to the public internet as-is; add auth first (planned
  alongside cloud deployment).

## Roadmap

Phases 1–2 shipped (Instagram publishing, real scheduler, token lifecycle).
Phase 3 = Leads · Phase 4 = Outreach · Phase 5 = polish & analytics.
