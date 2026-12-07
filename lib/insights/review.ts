import { notify } from "@/lib/notify";
import {
  editMessageText,
  sendMessage,
  telegramConfigured,
  type InlineKeyboard,
} from "@/lib/telegram";
import {
  draftText,
  generateDraft,
  getDraft,
  scheduleBlocker,
  setMessageId,
  type InsightDraft,
} from "./drafts";
import { PILLARS } from "./pillars";

const TELEGRAM_LIMIT = 4000;

export function reviewKeyboard(id: number): InlineKeyboard {
  return [
    [{ text: "Approve & post", callback_data: `a:${id}` }],
    [
      { text: "Rewrite", callback_data: `r:${id}` },
      { text: "Skip", callback_data: `s:${id}` },
    ],
  ];
}

export function reviewText(d: InsightDraft): string {
  const lint = d.lint_issues.length ? `Lint issues:\n- ${d.lint_issues.join("\n- ")}` : "Lint: clean";
  const head = [
    `LinkedIn draft #${d.id} | ${PILLARS[d.pillar].label}`,
    `Format: ${d.format} | Tone: ${d.tone}`,
    `Source: ${d.source_title ?? ""}`,
    d.source_url,
  ].join("\n");
  const foot = `${lint}\n\nReply to this message with new text to replace the draft.`;
  return `${head}\n\n${draftText(d)}\n\n${foot}`.slice(0, TELEGRAM_LIMIT);
}

/** Tell the owner something in the chat. Never throws. */
export async function tellOwner(text: string): Promise<void> {
  if (!telegramConfigured()) return;
  await sendMessage(text.slice(0, TELEGRAM_LIMIT)).catch((e) =>
    console.error("[insights] could not message owner:", (e as Error).message)
  );
}

/** Take the buttons off a message that a newer one has replaced. */
export async function retireMessage(messageId: number | null, note: string): Promise<void> {
  if (messageId === null || !telegramConfigured()) return;
  await editMessageText(messageId, note).catch(() => undefined);
}

/** Send the review to Telegram, or email a link to /insights when Telegram is not set up or fails. */
export async function sendReview(id: number): Promise<"telegram" | "email"> {
  const d = getDraft(id) as InsightDraft;
  if (telegramConfigured()) {
    try {
      setMessageId(id, await sendMessage(reviewText(d), reviewKeyboard(id)));
      return "telegram";
    } catch (e) {
      console.error("[insights] telegram review failed, falling back to email:", (e as Error).message);
    }
  }
  await notify({
    level: "info",
    title: `New LinkedIn draft to review (${PILLARS[d.pillar].label})`,
    body: draftText(d).slice(0, 300),
    link: "/insights",
    email: true,
  });
  return "email";
}

export interface Delivered {
  draft: InsightDraft;
  channel: "telegram" | "email";
}

export async function writeAbout(topic: string): Promise<Delivered> {
  const draft = await generateDraft(topic);
  return { draft, channel: await sendReview(draft.id) };
}

let scheduledRunning = false;

/** The daily job: one draft, only when nothing is pending and the last kept draft is old enough. */
export async function runScheduledDraft(): Promise<{ skipped: string } | Delivered> {
  if (scheduledRunning) return { skipped: "a scheduled run is already in progress" };
  const blocker = scheduleBlocker();
  if (blocker) return { skipped: blocker };
  scheduledRunning = true;
  try {
    const draft = await generateDraft();
    return { draft, channel: await sendReview(draft.id) };
  } catch (e) {
    const msg = (e as Error).message;
    await notify({ level: "error", title: "Scheduled LinkedIn draft failed", body: msg, link: "/insights" });
    await tellOwner(`The scheduled LinkedIn draft failed: ${msg}`);
    throw e;
  } finally {
    scheduledRunning = false;
  }
}
