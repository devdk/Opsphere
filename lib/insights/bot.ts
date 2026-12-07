import {
  answerCallbackQuery,
  isOwnerChat,
  sendMessage,
  type TgCallbackQuery,
  type TgMessage,
  type TgUpdate,
} from "@/lib/telegram";
import { addCorpusPosts, REASON_TEXT, type CorpusInput } from "./corpus";
import {
  approveDraft,
  draftText,
  editDraft,
  getDraft,
  getDraftByMessage,
  rewriteDraft,
  skipDraft,
} from "./drafts";
import { refreshStalePatterns } from "./patterns";
import { retireMessage, sendReview, tellOwner, writeAbout } from "./review";

const HELP = `Commands
/write <keywords> - research those keywords and draft a post
/save <linkedin post url> - save a post for learning. Put the post text on the following lines, then optional "reactions: N comments: N" lines
/help - this message

Each draft comes with Approve & post, Rewrite and Skip buttons. Reply to a draft message with new text to replace the draft.`;

const COUNT_LINE = /^(\s*(reactions|comments|reposts)\s*:\s*[\d,]+\s*)+$/i;
const PILLAR_LINE = /^\s*pillar\s*:\s*([\w-]+)\s*$/i;

/** `/save <url>`, then the post text, then optional trailing "reactions: N" and "pillar: x" lines. */
export function parseSave(body: string): CorpusInput | null {
  const m = body.trim().match(/^(\S+)\s*([\s\S]*)$/);
  if (!m) return null;
  const lines = m[2].split("\n");
  const input: CorpusInput = { url: m[1], text: "" };
  while (lines.length) {
    const last = lines[lines.length - 1];
    if (!last.trim()) {
      lines.pop();
    } else if (COUNT_LINE.test(last)) {
      for (const c of last.matchAll(/(reactions|comments|reposts)\s*:\s*([\d,]+)/gi)) {
        input[c[1].toLowerCase() as "reactions" | "comments" | "reposts"] = Number(c[2].replace(/,/g, ""));
      }
      lines.pop();
    } else if (PILLAR_LINE.test(last)) {
      input.pillar = (last.match(PILLAR_LINE) as RegExpMatchArray)[1].toLowerCase();
      lines.pop();
    } else {
      break;
    }
  }
  input.text = lines.join("\n").trim();
  return input;
}

async function onSave(body: string): Promise<void> {
  const input = parseSave(body);
  if (!input) return void (await sendMessage("Usage: /save <linkedin post url>, then the post text on the next lines."));
  const [r] = await addCorpusPosts([input], "telegram");
  if (!r.ok) return void (await sendMessage(`Not saved: ${REASON_TEXT[r.reason]}.`));
  await sendMessage(`Saved to ${r.pillar}.`);
  refreshStalePatterns().catch((e) => console.error("[insights] pattern refresh failed:", (e as Error).message));
}

async function onWrite(keywords: string): Promise<void> {
  if (!keywords) return void (await sendMessage("Usage: /write <keywords>"));
  await sendMessage(`Researching "${keywords.slice(0, 80)}"...`);
  try {
    await writeAbout(keywords);
  } catch (e) {
    await sendMessage(`Could not write a draft: ${(e as Error).message}`);
  }
}

async function onReplyEdit(m: TgMessage, text: string): Promise<boolean> {
  const draft = m.reply_to_message && getDraftByMessage(m.reply_to_message.message_id);
  if (!draft) return false;
  if (editDraft(draft.id, text) === null) {
    await sendMessage(`Draft #${draft.id} is already ${draft.review_state}, so it cannot be edited.`);
    return true;
  }
  await retireMessage(draft.telegram_message_id, `Draft #${draft.id} was replaced by your edit. See the newer message below.`);
  await sendReview(draft.id);
  return true;
}

async function onMessage(m: TgMessage): Promise<void> {
  if (!isOwnerChat(m.chat.id) || !m.text) return;
  const text = m.text.trim();
  const cmd = text.match(/^\/(\w+)(?:@\w+)?\s*([\s\S]*)$/);
  if (!cmd) {
    if (!(await onReplyEdit(m, text))) await sendMessage("Send /help to see what I can do.");
    return;
  }
  const [, name, rest] = cmd;
  if (name === "write") return onWrite(rest.trim());
  if (name === "save") return onSave(rest);
  if (name === "help" || name === "start") return void (await sendMessage(HELP));
  await sendMessage("Unknown command. Send /help.");
}

async function onCallback(q: TgCallbackQuery): Promise<void> {
  if (!isOwnerChat(q.message?.chat.id)) return;
  const m = q.data?.match(/^([ars]):(\d+)$/);
  const draft = m && getDraft(Number(m[2]));
  const messageId = q.message?.message_id;
  if (!m || !draft || messageId === undefined) return void (await answerCallbackQuery(q.id, "Unknown draft"));
  if (draft.telegram_message_id !== messageId) {
    return void (await answerCallbackQuery(q.id, "This message was replaced by a newer one"));
  }
  const id = draft.id;

  if (m[1] === "a") {
    const res = await approveDraft(id);
    await answerCallbackQuery(
      q.id,
      res.outcome === "published" ? "Posted" : res.outcome === "failed" ? "Posting failed" : `Already ${res.state}`
    );
    if (res.outcome === "published") {
      await retireMessage(messageId, `Posted to LinkedIn.

${draftText(draft)}`);
    } else if (res.outcome === "failed") {
      await retireMessage(messageId, `Posting failed, so the draft is back in your LinkedIn drafts. Error: ${res.error}`);
      await tellOwner(`Draft #${id} was not posted. ${res.error}`);
    }
    return;
  }

  if (m[1] === "s") {
    const skipped = skipDraft(id);
    await answerCallbackQuery(q.id, skipped ? "Skipped" : `Already ${getDraft(id)?.review_state}`);
    if (skipped) await retireMessage(messageId, `Skipped draft #${id}.`);
    return;
  }

  await answerCallbackQuery(q.id, "Rewriting...");
  try {
    if (!(await rewriteDraft(id))) return void (await tellOwner(`Draft #${id} is no longer pending.`));
  } catch (e) {
    return void (await tellOwner(`Rewrite failed: ${(e as Error).message}`));
  }
  await retireMessage(messageId, `Draft #${id} was rewritten. See the newer message below.`);
  await sendReview(id);
}

export async function handleUpdate(u: TgUpdate): Promise<void> {
  if (u.callback_query) return onCallback(u.callback_query);
  if (u.message) return onMessage(u.message);
}
