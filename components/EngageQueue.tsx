"use client";

import { useState } from "react";
import type { Engagement } from "@/lib/db";

const inputClass =
  "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent";

async function errorOf(r: Response): Promise<string> {
  const d = (await r.json().catch(() => null)) as { error?: string } | null;
  return d?.error ?? `request failed (${r.status})`;
}

function PasteForm({ onAdded }: { onAdded: (e: Engagement) => void }) {
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [author, setAuthor] = useState("");
  const [headline, setHeadline] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/engage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          post_url: url,
          text,
          author,
          author_headline: headline,
        }),
      });
      if (!r.ok) {
        setError(await errorOf(r));
        return;
      }
      onAdded((await r.json()) as Engagement);
      setUrl("");
      setText("");
      setAuthor("");
      setHeadline("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-xl border border-border bg-surface p-6"
    >
      <h2 className="text-lg font-semibold">Paste a post</h2>
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://www.linkedin.com/posts/..."
        required
        className={inputClass}
      />
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste the post text"
        rows={5}
        required
        className={inputClass}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="Author (optional)"
          className={inputClass}
        />
        <input
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          placeholder="Headline (optional)"
          className={inputClass}
        />
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-bg disabled:opacity-40"
        >
          {busy ? "Drafting…" : "Score & draft"}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </form>
  );
}

function Card({
  item,
  capped,
  onDone,
  onSkip,
}: {
  item: Engagement;
  capped: boolean;
  onDone: (id: number) => void;
  onSkip: (id: number) => void;
}) {
  const drafts = [
    { key: "A", text: item.draft_a ?? "" },
    { key: "B", text: item.draft_b ?? "" },
  ];
  const [picked, setPicked] = useState("A");
  const [comment, setComment] = useState(item.draft_a ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pick(key: string, text: string) {
    setPicked(key);
    setComment(text);
  }

  async function patch(body: object): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/engage/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        setError(await errorOf(r));
        return false;
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Clipboard and window.open run before any await so the click still counts
  // as the user gesture. The post is only marked done once both have fired.
  function copyAndOpen() {
    const text = comment.trim();
    if (!text) {
      setError("Comment is empty");
      return;
    }
    navigator.clipboard
      .writeText(text)
      .catch(() =>
        setError("Could not copy. Select the text and copy it by hand.")
      );
    window.open(item.post_url, "_blank", "noopener");
    patch({ action: "done", final_comment: text }).then((ok) => {
      if (ok) onDone(item.id);
    });
  }

  async function skip() {
    if (await patch({ action: "skip" })) onSkip(item.id);
  }

  return (
    <article className="space-y-3 rounded-xl border border-border bg-surface p-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium">{item.author || "Unknown author"}</p>
          {item.author_headline && (
            <p className="text-sm text-text-secondary">
              {item.author_headline}
            </p>
          )}
        </div>
        <div className="shrink-0 text-right">
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-bg">
            {item.score ?? 0}
          </span>
          {item.topic && (
            <p className="mt-1 text-xs text-text-secondary">{item.topic}</p>
          )}
        </div>
      </header>
      {item.reason && (
        <p className="text-sm text-text-secondary">{item.reason}</p>
      )}
      <p className="whitespace-pre-line text-sm text-text-secondary">
        {item.excerpt.length > 300
          ? `${item.excerpt.slice(0, 300)}…`
          : item.excerpt}
      </p>

      <div className="flex gap-2">
        {drafts.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => pick(d.key, d.text)}
            className={[
              "rounded-lg border px-3 py-1 text-xs",
              picked === d.key
                ? "border-accent bg-accent text-bg"
                : "border-border hover:bg-bg",
            ].join(" ")}
          >
            Draft {d.key}
          </button>
        ))}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={4}
        className={inputClass}
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={copyAndOpen}
          disabled={capped || busy}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-bg disabled:opacity-40"
        >
          Copy &amp; open
        </button>
        <button
          type="button"
          onClick={skip}
          disabled={busy}
          className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-bg disabled:opacity-40"
        >
          Skip
        </button>
        {capped && (
          <span className="text-xs text-text-secondary">
            Daily cap reached. Come back tomorrow.
          </span>
        )}
        {error && <span className="text-sm text-red-400">{error}</span>}
      </div>
    </article>
  );
}

export default function EngageQueue({
  initialQueue,
  initialDone,
  cap,
}: {
  initialQueue: Engagement[];
  initialDone: number;
  cap: number;
}) {
  const [items, setItems] = useState(initialQueue);
  const [done, setDone] = useState(initialDone);

  const remove = (id: number) =>
    setItems((xs) => xs.filter((x) => x.id !== id));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Engage</h1>
        <p className="mt-1 text-sm text-text-secondary">
          {done} of {cap} today
        </p>
      </header>

      <PasteForm
        onAdded={(e) =>
          setItems((xs) =>
            [...xs, e].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
          )
        }
      />

      {items.length === 0 ? (
        <p className="text-sm text-text-secondary">
          Nothing in the queue. Paste a post above.
        </p>
      ) : (
        items.map((it) => (
          <Card
            key={it.id}
            item={it}
            capped={done >= cap}
            onDone={(id) => {
              remove(id);
              setDone((n) => n + 1);
            }}
            onSkip={remove}
          />
        ))
      )}
    </div>
  );
}
