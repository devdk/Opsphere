import { generateJSON, generateText, type GenerateOptions } from "@/lib/gemini";

const RETRY_DELAYS_MS = [3000, 8000];
const TRANSIENT = /\b(503|429|UNAVAILABLE|overloaded|RESOURCE_EXHAUSTED)\b/i;

// The daily job runs unattended, and Gemini answers 503 under load often enough to matter.
async function retrying<T>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call();
    } catch (e) {
      if (attempt >= RETRY_DELAYS_MS.length || !TRANSIENT.test((e as Error).message)) throw e;
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
    }
  }
}

export const askText = (prompt: string, opts?: GenerateOptions) =>
  retrying(() => generateText(prompt, opts));

export const askJSON = <T = unknown>(prompt: string, opts?: GenerateOptions) =>
  retrying(() => generateJSON<T>(prompt, opts));
