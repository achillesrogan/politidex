import Link from "next/link";
import PageHead from "@/components/PageHead";
import { COMPARE_FIELDS, compareRows, requestedSlugs } from "@/lib/compare.mjs";
import { indexCards, loadCatalog, teaserFor } from "@/lib/handheld.mjs";

export const metadata = { title: "Comparison", robots: { index: false, follow: false } };

const LABELS: Record<string, string> = {
  name: "Name",
  office: "Office",
  party: "Party",
  state: "State",
  region: "State and district",
  receipts: "Current-cycle receipts",
};

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ who?: string; a?: string; b?: string }> }) {
  const cards = indexCards().map((card) => {
    const teaser = teaserFor(card.slug);
    return {
      ...card,
      receipts: teaser && teaser.values.receipts && teaser.values.receipts.display ? teaser.values.receipts.display : "",
    };
  });
  if (!cards.length) {
    return (
      <div className="max-w-3xl">
        <PageHead kicker="Record" title="Comparison" dek="No officials are on file for comparison in this build." />
      </div>
    );
  }
  const params = await searchParams;
  const slugs = requestedSlugs(params.who || [params.a, params.b].filter(Boolean).join(","));
  const rows = compareRows(slugs, cards);
  const catalog = loadCatalog().members;
  return (
    <div>
      <PageHead kicker="Record" title="Comparison" dek="The same fields, in the order you asked for. No score, no rank, and no highlighted winner." />
      <form className="compare-pick" method="get" action="/compare">
        <label>
          First official
          <select name="a" defaultValue={slugs[0] || ""}>
            <option value="">Choose an official</option>
            {catalog.map((row) => <option key={row.person.slug} value={row.person.slug}>{row.person.name}</option>)}
          </select>
        </label>
        <label>
          Second official
          <select name="b" defaultValue={slugs[1] || ""}>
            <option value="">Choose an official</option>
            {catalog.map((row) => <option key={"b-" + row.person.slug} value={row.person.slug}>{row.person.name}</option>)}
          </select>
        </label>
        <button type="submit" className="console-btn">Compare</button>
      </form>
      {rows.length < 2 ? <p>Choose two officials, or open a profile and use Compare with...</p> : null}
      {rows.length >= 2 ? (
        <table className="compare-table">
          <thead>
            <tr>
              <th>Field</th>
              {rows.map((row) => <th key={row.slug}>{row.missing ? row.slug : row.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {COMPARE_FIELDS.map((field) => (
              <tr key={field}>
                <th>{LABELS[field]}</th>
                {rows.map((row) => (
                  <td key={row.slug}>
                    {row.missing ? "No official on file for this name" : (row[field as keyof typeof row] || "Not listed on this record")}
                    {field === "name" && !row.missing ? <> · <Link href={"/p/" + row.slug}>Open profile</Link></> : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
