export interface Pillar {
  label: string;
  feeds: string[];
  hnQuery: string;
}

export const PILLARS = {
  cybersecurity: {
    label: "Cybersecurity",
    feeds: [
      "https://krebsonsecurity.com/feed/",
      "https://www.bleepingcomputer.com/feed/",
      "https://therecord.media/feed",
      "https://www.schneier.com/feed/atom/",
    ],
    hnQuery: "security vulnerability",
  },
  llms: {
    label: "LLMs",
    feeds: [
      "https://simonwillison.net/atom/everything/",
      "https://huggingface.co/blog/feed.xml",
    ],
    hnQuery: "LLM",
  },
  "ai-native": {
    label: "AI-native software",
    feeds: ["https://www.latent.space/feed", "https://simonwillison.net/atom/everything/"],
    hnQuery: "AI agents",
  },
  cybernetics: {
    label: "Cybernetics",
    feeds: ["https://rss.arxiv.org/rss/eess.SY"],
    hnQuery: "control systems feedback",
  },
} as const satisfies Record<string, Pillar>;

export type PillarId = keyof typeof PILLARS;
export const PILLAR_IDS = Object.keys(PILLARS) as PillarId[];

export function isPillarId(v: unknown): v is PillarId {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(PILLARS, v);
}

export const FORMATS = {
  "sharp-take":
    "Open with DK's position in one line, give the reasoning in 2-3 short paragraphs grounded in the source, end with one specific question for readers.",
  explainer:
    "Explain what happened or how the thing works in plain words, step by step, then say what it means for builders. End with a one-line takeaway.",
  "three-lessons":
    "Open with one line of context, then exactly three numbered lessons from the source, each one or two sentences. End with a short closing line.",
  "question-led":
    "Open with a sharp question the source answers or raises. Work through it in short paragraphs and land on DK's answer.",
  "myth-vs-reality":
    "Open by stating a common belief in one line. Then say what the source shows instead, with specifics. End with what to do differently.",
  breakdown:
    "Open with a hook line of under 12 words. Then three short paragraphs that start with the labels 'What happened:', 'Why it matters:' and 'What to do:'. No other headings.",
} as const;
export type FormatId = keyof typeof FORMATS;
export const FORMAT_IDS = Object.keys(FORMATS) as FormatId[];

export const TONES = {
  "dry and direct": "Understated, blunt, a little wry. No exclamation marks.",
  curious: "Open-minded and exploratory. Wonders aloud, admits what is not yet clear.",
  sceptical: "Questions the claims, asks for evidence, separates hype from substance.",
  practical: "Focused on what a reader can do on Monday morning. Concrete and useful.",
  "warm and plain": "Friendly, simple words, like explaining to a smart colleague over coffee.",
} as const;
export type ToneId = keyof typeof TONES;
export const TONE_IDS = Object.keys(TONES) as ToneId[];

export function isFormatId(v: unknown): v is FormatId {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(FORMATS, v);
}
export function isToneId(v: unknown): v is ToneId {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(TONES, v);
}
