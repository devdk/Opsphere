import { RefreshPatternsButton, PasteCorpusForm, WriteAboutForm } from "@/components/InsightsForms";
import { corpusCounts } from "@/lib/insights/corpus";
import { listDrafts } from "@/lib/insights/drafts";
import { listPatterns } from "@/lib/insights/patterns";
import { PILLARS, PILLAR_IDS } from "@/lib/insights/pillars";
import { telegramConfigured } from "@/lib/telegram";

export const dynamic = "force-dynamic";

const STATE_STYLE: Record<string, string> = {
  pending: "text-accent",
  approved: "text-text-primary",
  published: "text-text-primary",
  skipped: "text-text-secondary",
  failed: "text-red-400",
};

const pct = (n: number) => `${Math.round(n * 100)}%`;

export default function InsightsPage() {
  const counts = corpusCounts();
  const patterns = listPatterns();
  const drafts = listDrafts();

  return (
    <div className="max-w-3xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold">Insights</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Drafts are reviewed on {telegramConfigured() ? "Telegram" : "this page and by email (Telegram is not set up)"}.
          Approved drafts post to your LinkedIn.
        </p>
      </header>

      <WriteAboutForm />
      <PasteCorpusForm />

      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">What works, by pillar</h2>
        <div className="mt-4 space-y-5">
          {PILLAR_IDS.map((id) => {
            const p = patterns[id];
            return (
              <div key={id} className="border-t border-border pt-4 first:border-t-0 first:pt-0">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-medium">
                    {PILLARS[id].label}
                    <span className="ml-2 text-text-secondary">{counts[id]} saved posts</span>
                  </h3>
                  <RefreshPatternsButton pillar={id} disabled={counts[id] === 0} />
                </div>
                {p ? (
                  <div className="mt-2 space-y-2 text-sm text-text-secondary">
                    <p>
                      From {p.postCount} posts, refreshed {p.refreshedAt} UTC. Median {p.stats.medianWords} words,
                      first line {p.stats.medianFirstLineWords} words, {pct(p.stats.shareEndingInQuestion)} end on a
                      question, {pct(p.stats.shareUsingLists)} use lists, {p.stats.meanHashtags.toFixed(1)} hashtags.
                    </p>
                    {(
                      [
                        ["Hooks", p.brief.hooks],
                        ["Structures", p.brief.formats],
                        ["Angles", p.brief.angles],
                        ["Avoid", p.brief.avoid],
                      ] as const
                    ).map(([label, items]) => (
                      <div key={label}>
                        <span className="text-text-primary">{label}</span>
                        <ul className="ml-5 list-disc">
                          {items.map((x, i) => (
                            <li key={i}>{x}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                    <p>
                      <span className="text-text-primary">Length</span> {p.brief.length}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-text-secondary">
                    No brief yet. It builds itself after 5 saved posts, or press Refresh.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Drafts</h2>
        {drafts.length === 0 ? (
          <p className="mt-3 text-sm text-text-secondary">No drafts yet. The first one is written at 08:00 IST.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {drafts.map((d) => (
              <li key={d.id} className="border-t border-border pt-4 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                  <span className={`font-medium ${STATE_STYLE[d.review_state]}`}>{d.review_state}</span>
                  <span>{PILLARS[d.pillar].label}</span>
                  <span>{d.format}</span>
                  <span>{d.tone}</span>
                  {d.topic_request && <span>asked: {d.topic_request}</span>}
                  <span>{d.created_at} UTC</span>
                </div>
                <p className="mt-1 text-sm">
                  Source:{" "}
                  <a
                    href={d.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent hover:underline"
                  >
                    {d.source_title ?? d.source_url}
                  </a>
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-text-secondary">{d.text}</p>
                {d.lint_issues.length > 0 && (
                  <p className="mt-2 text-xs text-red-400">Lint: {d.lint_issues.join("; ")}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
