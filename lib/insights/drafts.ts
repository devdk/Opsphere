import { db, initSchema, createPost, getPostById, updatePost } from "@/lib/db";
import { publishPost } from "@/lib/publish";
import { classifyPillar } from "./corpus";
import { getPatterns } from "./patterns";
import {
  FORMAT_IDS,
  PILLAR_IDS,
  TONE_IDS,
  type FormatId,
  type PillarId,
  type ToneId,
} from "./pillars";
import {
  findStoryForKeywords,
  findStoryForPillar,
  readStory,
  canonicalUrl,
  type Story,
} from "./research";
import { joinPost, lengthBand, lintPost, splitPost, writePost } from "./writer";

export type ReviewState = "pending" | "approved" | "published" | "skipped" | "failed";

export interface InsightDraft {
  id: number;
  post_id: number;
  pillar: PillarId;
  format: FormatId;
  tone: ToneId;
  topic_request: string | null;
  source_url: string;
  source_title: string | null;
  lint_issues: string[];
  review_state: ReviewState;
  telegram_message_id: number | null;
  created_at: string;
}

export interface DraftView extends InsightDraft {
  text: string;
}

/** Hours that must pass since the last kept draft before the schedule makes another. */
export const MIN_GAP_HOURS = 40;
const STORY_ATTEMPTS = 3;
const MIN_SOURCE_CHARS = 300;

interface Row extends Omit<InsightDraft, "lint_issues"> {
  lint_issues: string;
}

const toDraft = (r: Row): InsightDraft => ({ ...r, lint_issues: JSON.parse(r.lint_issues) as string[] });

export function getDraft(id: number): InsightDraft | undefined {
  initSchema();
  const r = db.prepare("SELECT * FROM insight_drafts WHERE id = ?").get(id) as Row | undefined;
  return r && toDraft(r);
}

export function getDraftByMessage(messageId: number): InsightDraft | undefined {
  initSchema();
  const r = db
    .prepare("SELECT * FROM insight_drafts WHERE telegram_message_id = ?")
    .get(messageId) as Row | undefined;
  return r && toDraft(r);
}

export function draftText(d: InsightDraft): string {
  const post = getPostById(d.post_id);
  return joinPost(post?.caption ?? null, post?.hashtags ?? null);
}

export function listDrafts(limit = 30): DraftView[] {
  initSchema();
  const rows = db
    .prepare("SELECT * FROM insight_drafts ORDER BY id DESC LIMIT ?")
    .all(limit) as Row[];
  return rows.map((r) => ({ ...toDraft(r), text: draftText(toDraft(r)) }));
}

const sqliteTime = (s: string) => Date.parse(s.replace(" ", "T") + "Z");

/** Why the schedule should not generate right now, or null when it should. */
export function scheduleBlocker(now = Date.now()): string | null {
  initSchema();
  if (db.prepare("SELECT 1 FROM insight_drafts WHERE review_state = 'pending' LIMIT 1").get()) {
    return "a draft is still waiting for review";
  }
  const last = db
    .prepare("SELECT created_at FROM insight_drafts WHERE review_state != 'skipped' ORDER BY id DESC LIMIT 1")
    .get() as { created_at: string } | undefined;
  if (last && now - sqliteTime(last.created_at) < MIN_GAP_HOURS * 3_600_000) {
    return `the last kept draft is under ${MIN_GAP_HOURS} hours old`;
  }
  return null;
}

/** The pillar used least recently, so the four take turns. */
function nextPillar(): PillarId {
  const last = new Map(
    (db.prepare("SELECT pillar, MAX(id) AS id FROM insight_drafts GROUP BY pillar").all() as {
      pillar: PillarId;
      id: number;
    }[]).map((r) => [r.pillar, r.id])
  );
  return [...PILLAR_IDS].sort((a, b) => (last.get(a) ?? 0) - (last.get(b) ?? 0))[0];
}

function pick<T>(all: readonly T[], avoid: T[]): T {
  const ok = all.filter((x) => !avoid.includes(x));
  const from = ok.length ? ok : all;
  return from[Math.floor(Math.random() * from.length)];
}

/** Neither the format nor the tone repeats from the last two drafts (plus any extra to avoid). */
function pickFormatAndTone(extra?: { format: FormatId; tone: ToneId }): { format: FormatId; tone: ToneId } {
  const recent = db
    .prepare("SELECT format, tone FROM insight_drafts ORDER BY id DESC LIMIT 2")
    .all() as { format: FormatId; tone: ToneId }[];
  if (extra) recent.push(extra);
  return {
    format: pick(FORMAT_IDS, recent.map((r) => r.format)),
    tone: pick(TONE_IDS, recent.map((r) => r.tone)),
  };
}

interface SourceMeta {
  source: "insights";
  sourceName: string;
  articleText: string;
}

async function findReadableStory(
  find: (skip: Set<string>) => Promise<Story | null>
): Promise<{ story: Story; articleText: string }> {
  const skip = new Set<string>();
  for (let i = 0; i < STORY_ATTEMPTS; i++) {
    const story = await find(skip);
    if (!story) throw new Error(i === 0 ? "no fresh story matched" : "no readable story found");
    const articleText = await readStory(story);
    if (articleText.length >= MIN_SOURCE_CHARS) return { story, articleText };
    skip.add(canonicalUrl(story.url));
  }
  throw new Error("no readable story found");
}

/** Research, write and store one draft. `topic` makes it an on-demand request. */
export async function generateDraft(topic?: string): Promise<InsightDraft> {
  initSchema();
  const pillar = topic
    ? (await classifyPillar(topic).catch(() => null)) ?? nextPillar()
    : nextPillar();
  const { story, articleText } = await findReadableStory((skip) =>
    topic ? findStoryForKeywords(topic, pillar, skip) : findStoryForPillar(pillar, skip)
  );

  const { format, tone } = pickFormatAndTone();
  const written = await writePost({
    pillar,
    format,
    tone,
    story,
    articleText,
    patterns: getPatterns(pillar),
  });
  const { caption, hashtags } = splitPost(written.text);
  const meta: SourceMeta = { source: "insights", sourceName: story.source, articleText };

  return db.transaction(() => {
    const post = createPost({
      platform: "linkedin",
      topic: story.title.slice(0, 120),
      caption,
      hashtags: hashtags ?? undefined,
      content_json: JSON.stringify(meta),
      status: "draft",
    });
    const info = db
      .prepare(
        `INSERT INTO insight_drafts (post_id, pillar, format, tone, topic_request, source_url, source_title, lint_issues)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(post.id, pillar, format, tone, topic ?? null, story.url, story.title, JSON.stringify(written.issues));
    return getDraft(Number(info.lastInsertRowid)) as InsightDraft;
  })();
}

function setState(id: number, state: ReviewState): void {
  db.prepare("UPDATE insight_drafts SET review_state = ? WHERE id = ?").run(state, id);
}

export type ApproveOutcome =
  | { outcome: "published" }
  | { outcome: "already"; state: ReviewState | undefined }
  | { outcome: "failed"; error: string };

/**
 * The conditional UPDATE is the claim. Only the call that changes a row may
 * publish, so a double tap or a replayed callback cannot post twice.
 */
export async function approveDraft(id: number): Promise<ApproveOutcome> {
  initSchema();
  const claimed = db
    .prepare("UPDATE insight_drafts SET review_state = 'approved' WHERE id = ? AND review_state = 'pending'")
    .run(id).changes;
  if (claimed !== 1) return { outcome: "already", state: getDraft(id)?.review_state };

  const draft = getDraft(id) as InsightDraft;
  updatePost(draft.post_id, { status: "approved" });
  try {
    await publishPost(draft.post_id);
    setState(id, "published");
    return { outcome: "published" };
  } catch (e) {
    setState(id, "failed");
    updatePost(draft.post_id, { status: "draft" });
    return { outcome: "failed", error: (e as Error).message };
  }
}

export function skipDraft(id: number): boolean {
  initSchema();
  return (
    db
      .prepare("UPDATE insight_drafts SET review_state = 'skipped' WHERE id = ? AND review_state = 'pending'")
      .run(id).changes === 1
  );
}

/** Replace a pending draft's text. Returns the new lint issues, or null if it is no longer pending. */
function replaceText(id: number, text: string, extra: { format?: FormatId; tone?: ToneId } = {}): string[] | null {
  return db.transaction(() => {
    const d = getDraft(id);
    if (!d || d.review_state !== "pending") return null;
    const { issues } = lintPost(text, lengthBand(getPatterns(d.pillar)));
    const { caption, hashtags } = splitPost(text);
    updatePost(d.post_id, { caption, hashtags: hashtags ?? "" });
    db.prepare("UPDATE insight_drafts SET lint_issues = ?, format = ?, tone = ? WHERE id = ?").run(
      JSON.stringify(issues),
      extra.format ?? d.format,
      extra.tone ?? d.tone,
      id
    );
    return issues;
  })();
}

export function editDraft(id: number, text: string): string[] | null {
  initSchema();
  return replaceText(id, text.trim());
}

export async function rewriteDraft(id: number): Promise<boolean> {
  initSchema();
  const d = getDraft(id);
  const post = d && getPostById(d.post_id);
  if (!d || !post || d.review_state !== "pending") return false;
  const meta = JSON.parse(post.content_json ?? "{}") as Partial<SourceMeta>;
  if (!meta.articleText) throw new Error("this draft has no stored source text to rewrite from");

  const { format, tone } = pickFormatAndTone({ format: d.format, tone: d.tone });
  const written = await writePost({
    pillar: d.pillar,
    format,
    tone,
    story: { url: d.source_url, title: d.source_title ?? "", summary: "", source: meta.sourceName ?? "" },
    articleText: meta.articleText,
    patterns: getPatterns(d.pillar),
  });
  return replaceText(id, written.text, { format, tone }) !== null;
}

export function setMessageId(id: number, messageId: number): void {
  db.prepare("UPDATE insight_drafts SET telegram_message_id = ? WHERE id = ?").run(messageId, id);
}
