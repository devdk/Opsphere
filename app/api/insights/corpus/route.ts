import { NextResponse } from "next/server";
import { addCorpusPosts, REASON_TEXT, type CorpusInput } from "@/lib/insights/corpus";
import { refreshStalePatterns } from "@/lib/insights/patterns";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/insights/corpus  { url, text, author?, reactions?, comments?, reposts?, pillar? } or { posts: [...] }
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | (CorpusInput & { posts?: CorpusInput[] })
    | null;
  const inputs = Array.isArray(body?.posts) ? body.posts : body ? [body] : [];
  if (!inputs.length) return NextResponse.json({ error: "no posts given" }, { status: 400 });

  const results = await addCorpusPosts(inputs, "paste");
  const added = results.filter((r) => r.ok).length;
  const failures = results.flatMap((r, i) =>
    r.ok ? [] : [{ index: i, reason: r.reason, message: REASON_TEXT[r.reason] }]
  );
  if (added) {
    refreshStalePatterns().catch((e) =>
      console.error("[insights] pattern refresh failed:", (e as Error).message)
    );
  }
  return NextResponse.json({ added, results, failures }, { status: added ? 200 : 422 });
}
