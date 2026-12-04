"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PILLARS, PILLAR_IDS } from "@/lib/insights/pillars";

const inputClass =
  "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent";
const buttonClass =
  "rounded-lg bg-accent px-4 py-2 text-sm font-medium text-bg disabled:opacity-40";

type Reply = { ok: boolean; data: Record<string, unknown> };

async function post(url: string, body: object): Promise<Reply> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  return { ok: r.ok, data };
}

function failureText(data: Record<string, unknown>): string {
  const failures = data.failures as { message: string }[] | undefined;
  return failures?.[0]?.message ?? (data.error as string) ?? "request failed";
}

const EMPTY = { url: "", author: "", text: "", reactions: "", comments: "", pillar: "" };

export function PasteCorpusForm() {
  const router = useRouter();
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set =
    (k: keyof typeof EMPTY) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setF({ ...f, [k]: e.target.value });

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { ok, data } = await post("/api/insights/corpus", {
        url: f.url,
        author: f.author,
        text: f.text,
        reactions: f.reactions === "" ? null : Number(f.reactions),
        comments: f.comments === "" ? null : Number(f.comments),
        pillar: f.pillar || null,
      });
      if (!ok) return setMsg({ ok: false, text: failureText(data) });
      setMsg({ ok: true, text: "Saved." });
      setF(EMPTY);
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-surface p-6">
      <h2 className="text-lg font-semibold">Save an example post</h2>
      <p className="text-sm text-text-secondary">
        Paste a LinkedIn post that did well. Opsphere learns the patterns from these.
      </p>
      <input
        value={f.url}
        onChange={set("url")}
        placeholder="https://www.linkedin.com/posts/..."
        required
        className={inputClass}
      />
      <textarea
        value={f.text}
        onChange={set("text")}
        placeholder="Paste the post text"
        rows={5}
        required
        className={inputClass}
      />
      <div className="grid gap-3 sm:grid-cols-4">
        <input value={f.author} onChange={set("author")} placeholder="Author (optional)" className={inputClass} />
        <input
          value={f.reactions}
          onChange={set("reactions")}
          type="number"
          min={0}
          placeholder="Reactions"
          className={inputClass}
        />
        <input
          value={f.comments}
          onChange={set("comments")}
          type="number"
          min={0}
          placeholder="Comments"
          className={inputClass}
        />
        <select value={f.pillar} onChange={set("pillar")} className={inputClass}>
          <option value="">Pillar: detect</option>
          {PILLAR_IDS.map((id) => (
            <option key={id} value={id}>
              {PILLARS[id].label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className={buttonClass}>
          {busy ? "Saving..." : "Save post"}
        </button>
        {msg && <p className={`text-sm ${msg.ok ? "text-accent" : "text-red-400"}`}>{msg.text}</p>}
      </div>
    </form>
  );
}

export function WriteAboutForm() {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { ok, data } = await post("/api/insights/write", { topic });
      if (!ok) return setMsg({ ok: false, text: failureText(data) });
      setMsg({ ok: true, text: "Draft ready. Check Telegram, or the list below." });
      setTopic("");
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-surface p-6">
      <h2 className="text-lg font-semibold">Write about</h2>
      <p className="text-sm text-text-secondary">
        Keywords or a topic. Opsphere finds a recent story, researches it and drafts a post for review.
      </p>
      <div className="flex gap-3">
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. prompt injection in coding agents"
          required
          minLength={3}
          className={inputClass}
        />
        <button type="submit" disabled={busy} className={`${buttonClass} shrink-0`}>
          {busy ? "Researching..." : "Write"}
        </button>
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-accent" : "text-red-400"}`}>{msg.text}</p>}
    </form>
  );
}

export function RefreshPatternsButton({ pillar, disabled }: { pillar: string; disabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setBusy(true);
    setError(null);
    try {
      const { ok, data } = await post("/api/insights/patterns", { pillar });
      if (!ok) return setError(failureText(data));
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={refresh}
        disabled={busy || disabled}
        className="rounded-lg border border-border px-3 py-1 text-xs hover:border-accent disabled:opacity-40"
      >
        {busy ? "Refreshing..." : "Refresh"}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </span>
  );
}
