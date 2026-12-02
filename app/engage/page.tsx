import EngageQueue from "@/components/EngageQueue";
import { DAILY_CAP, doneToday, queue } from "@/lib/engage";
import { listLeadsWithLinkedin } from "@/lib/leads";

export const dynamic = "force-dynamic";

export default function EngagePage() {
  const leads = listLeadsWithLinkedin();

  return (
    <div className="max-w-3xl space-y-8">
      <EngageQueue
        initialQueue={queue()}
        initialDone={doneToday()}
        cap={DAILY_CAP}
      />

      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Check today</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Open these LinkedIn pages, find a recent post, and paste it above.
        </p>
        {leads.length === 0 ? (
          <p className="mt-4 text-sm text-text-secondary">
            No leads with a LinkedIn page yet.
          </p>
        ) : (
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            {leads.map((l) => (
              <li key={l.id}>
                <a
                  href={l.linkedin as string}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline"
                >
                  {l.name ?? l.linkedin}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
