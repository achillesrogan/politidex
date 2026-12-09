import PageHead from "@/components/PageHead";
import { COMPARE_FIELDS, compareRows, peopleIndexOpen, requestedSlugs } from "@/lib/compare.mjs";
import { indexCards } from "@/lib/handheld.mjs";

export const metadata = { title: "Comparison", robots: { index: false, follow: false } };

const LABELS: Record<string, string> = {
  name: "Name",
  office: "Office",
  party: "Party",
  state: "State",
  region: "State and district",
};

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const open = peopleIndexOpen(process.env);
  if (!open) {
    return (
      <div className="max-w-3xl">
        <PageHead kicker="Record" title="Comparison" dek="This comparison is not available." />
        <p>The people index is off, so this page does not list officials.</p>
      </div>
    );
  }
  const params = await searchParams;
  const slugs = requestedSlugs(params.who);
  const rows = compareRows(slugs, indexCards());
  return (
    <div>
      <PageHead kicker="Record" title="Comparison" dek="The same fields, in the order you asked for. No score, no rank, and no highlighted winner." />
      {rows.length < 2 ? <p>Add at least two slugs in the address, separated by commas, as <span className="cite">/compare?who=one,two</span>.</p> : null}
      {rows.length >= 2 ? (
        <table>
          <thead>
            <tr>
              <th>Field</th>
              {rows.map((row) => <th key={row.slug}>{row.slug}</th>)}
            </tr>
          </thead>
          <tbody>
            {COMPARE_FIELDS.map((field) => (
              <tr key={field}>
                <th>{LABELS[field]}</th>
                {rows.map((row) => <td key={row.slug}>{row.missing ? "No data on file" : (row[field as keyof typeof row] || "No data on file")}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
