import { NextResponse } from "next/server";
import { addPost, EngageError } from "@/lib/engage";

export const dynamic = "force-dynamic";

const MIN_TEXT = 20;

// POST /api/engage  { post_url, text, author?, author_headline? }
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  const text = str(body?.text).trim();
  if (text.length < MIN_TEXT) {
    return NextResponse.json(
      { error: `paste the post text (at least ${MIN_TEXT} characters)` },
      { status: 400 }
    );
  }

  try {
    const row = await addPost({
      postUrl: str(body?.post_url),
      text,
      author: str(body?.author),
      authorHeadline: str(body?.author_headline),
    });
    return NextResponse.json(row);
  } catch (e) {
    if (e instanceof EngageError) {
      if (e.code === "duplicate") {
        return NextResponse.json({ error: e.message }, { status: 409 });
      }
      if (e.code === "invalid_url") {
        return NextResponse.json({ error: e.message }, { status: 400 });
      }
    }
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
