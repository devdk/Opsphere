/*
 * Prints the chat id of whoever sent /start to your bot, so you can set
 * TELEGRAM_CHAT_ID.  Run:  npm run telegram:chat-id
 * Message your bot "/start" in Telegram first.
 */
const fs = require("fs");
const path = require("path");

(function loadEnv() {
  const f = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
})();

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set in .env.local. Create a bot with @BotFather first.");
  process.exit(1);
}
const base = (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/+$/, "");

(async () => {
  const res = await fetch(`${base}/bot${token}/getUpdates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ allowed_updates: ["message"] }),
  });
  const data = await res.json().catch(() => null);
  if (!data || !data.ok) {
    console.error(`Telegram refused the request: ${(data && data.description) || res.status}`);
    process.exit(1);
  }
  const starts = data.result.filter((u) => u.message && /^\/start\b/.test(u.message.text || ""));
  if (!starts.length) {
    console.error('No /start message found. Open your bot in Telegram, send "/start", then run this again.');
    process.exit(1);
  }
  const { chat, from } = starts[starts.length - 1].message;
  const who = [from && from.first_name, from && from.username && `@${from.username}`].filter(Boolean).join(" ");
  console.log(`TELEGRAM_CHAT_ID=${chat.id}${who ? `   (${who})` : ""}`);
})().catch((e) => {
  console.error(`Could not reach Telegram: ${e.message}`);
  process.exit(1);
});
