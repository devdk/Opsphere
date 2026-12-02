import { getSetting, initSchema, setSetting } from "./db";

export interface TgMessage {
  message_id: number;
  chat: { id: number };
  text?: string;
  reply_to_message?: { message_id: number };
}

export interface TgCallbackQuery {
  id: string;
  data?: string;
  message?: TgMessage;
}

export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: TgCallbackQuery;
}

export type InlineKeyboard = { text: string; callback_data: string }[][];

const OFFSET_KEY = "telegram_offset";
const POLL_SECONDS = 25;
const RETRY_MS = 5000;

const base = () => (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/+$/, "");

export const telegramConfigured = () =>
  Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

/** True only for the one chat DK configured. Everything else is ignored. */
export function isOwnerChat(chatId: number | undefined): boolean {
  const owner = process.env.TELEGRAM_CHAT_ID;
  return Boolean(owner) && chatId !== undefined && String(chatId) === owner;
}

// Errors name the method, never the URL, because the URL contains the bot token.
async function call<T>(method: string, body: object, timeoutMs = 15_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base()}/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new Error(`Telegram ${method} failed: ${(e as Error).name}`);
  }
  const data = (await res.json().catch(() => null)) as
    | { ok: boolean; result?: T; description?: string }
    | null;
  if (!data?.ok) throw new Error(`Telegram ${method} failed: ${data?.description ?? res.status}`);
  return data.result as T;
}

const chatId = () => process.env.TELEGRAM_CHAT_ID as string;

export async function sendMessage(text: string, keyboard?: InlineKeyboard): Promise<number> {
  const m = await call<TgMessage>("sendMessage", {
    chat_id: chatId(),
    text,
    disable_web_page_preview: true,
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
  return m.message_id;
}

/** Omitting the keyboard removes it from the message. */
export async function editMessageText(messageId: number, text: string, keyboard?: InlineKeyboard): Promise<void> {
  await call("editMessageText", {
    chat_id: chatId(),
    message_id: messageId,
    text,
    disable_web_page_preview: true,
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
}

export async function answerCallbackQuery(id: string, text?: string): Promise<void> {
  await call("answerCallbackQuery", { callback_query_id: id, ...(text ? { text } : {}) });
}

async function getUpdates(offset: number): Promise<TgUpdate[]> {
  return call<TgUpdate[]>(
    "getUpdates",
    { offset, timeout: POLL_SECONDS, allowed_updates: ["message", "callback_query"] },
    (POLL_SECONDS + 10) * 1000
  );
}

const globalForPoller = globalThis as unknown as { _tgPoller?: { stop: boolean } };

/**
 * Long-polls getUpdates. No webhook, so no public URL is needed. The offset is
 * saved before each handler runs, so a restart never replays an update.
 */
export function startTelegramPoller(handle: (u: TgUpdate) => Promise<void>): void {
  // Without a chat id every update would be dropped, including the /start that
  // `npm run telegram:chat-id` needs to read.
  if (!telegramConfigured() || globalForPoller._tgPoller) return;
  initSchema();
  const state = { stop: false };
  globalForPoller._tgPoller = state;
  console.log("[telegram] polling started");

  void (async () => {
    let offset = Number(getSetting(OFFSET_KEY) ?? 0) || 0;
    while (!state.stop) {
      try {
        for (const u of await getUpdates(offset)) {
          offset = u.update_id + 1;
          setSetting(OFFSET_KEY, String(offset));
          handle(u).catch((e) => console.error("[telegram] handler failed:", (e as Error).message));
        }
      } catch (e) {
        console.error("[telegram] poll failed:", (e as Error).message);
        await new Promise((r) => setTimeout(r, RETRY_MS));
      }
    }
  })();
}

export function stopTelegramPoller(): void {
  if (globalForPoller._tgPoller) globalForPoller._tgPoller.stop = true;
  globalForPoller._tgPoller = undefined;
}
