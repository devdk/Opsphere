import { NextResponse } from "next/server";
import { EngageError, markDone, skip } from "@/lib/engage";

export const dynamic = "force-dynamic";

// PATCH /api/engage/:id  { action: "done", final_comment } | { action: "skip" }
export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const id = Number(params.id);
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    final_comment?: unknown;
  } | null;
  if (!Number.isInteger(id) || (body?.action !== "done" && body?.action !== "skip")) {
    return NextResponse.json(
      { error: 'action must be "done" or "skip"' },
      { status: 400 }
    );
  }

  try {
    const row =
      body.action === "done"
        ? markDone(
            id,
            typeof body.final_comment === "string" ? body.final_comment : ""
          )
        : skip(id);
    return NextResponse.json(row);
  } catch (e) {
    if (e instanceof EngageError) {
      const status = e.code === "cap_reached" ? 429 : 400;
      return NextResponse.json({ error: e.message }, { status });
    }
    throw e;
  }
}
