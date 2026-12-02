import { listLeads } from "@/lib/leads";

export const dynamic = "force-dynamic";

const COMMAND =
  'npm run leads:find -- "digital marketing agency" --city "Manchester, UK" --country gb --limit 20';

const HEADERS = [
  "Name",
  "Category",
  "Location",
  "Email",
  "Phone",
  "Rating",
  "Platform",
  "LinkedIn",
  "Status",
];

const linkClass = "text-accent hover:underline";

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
      {children}
    </a>
  );
}

export default function LeadsPage() {
  const leads = listLeads();
  const withEmail = leads.filter((l) => l.email).length;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold">Leads</h1>
        <p className="mt-1 text-sm text-text-secondary">
          {leads.length} leads · {withEmail} with an email
        </p>
      </header>

      {leads.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-10 text-center">
          <p className="text-text-secondary">No leads yet. Find some with:</p>
          <code className="mt-3 inline-block rounded-lg border border-border px-3 py-2 text-sm text-text-primary">
            {COMMAND}
          </code>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-text-secondary">
              <tr>
                {HEADERS.map((h) => (
                  <th key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium text-text-primary">
                    {l.website ? (
                      <ExternalLink href={l.website}>{l.name}</ExternalLink>
                    ) : (
                      l.name
                    )}
                  </td>
                  <td className="px-4 py-3 text-text-secondary">{l.agency_type}</td>
                  <td className="px-4 py-3 text-text-secondary">{l.location}</td>
                  <td className="px-4 py-3 text-text-secondary">{l.email}</td>
                  <td className="px-4 py-3 text-text-secondary">{l.phone}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-text-secondary">
                    {l.rating !== null ? `${l.rating} (${l.review_count ?? 0})` : ""}
                  </td>
                  <td className="px-4 py-3 text-text-secondary">{l.cms}</td>
                  <td className="px-4 py-3">
                    {l.linkedin && <ExternalLink href={l.linkedin}>LinkedIn</ExternalLink>}
                  </td>
                  <td className="px-4 py-3 text-text-secondary">{l.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
