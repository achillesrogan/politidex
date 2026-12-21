"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { COMPARE_FIELDS, compareRows } from "@/lib/compare.mjs";

const LABELS: Record<string, string> = {
  name: "Name",
  office: "Office",
  party: "Party",
  state: "State",
  region: "State and district",
  receipts: "Current-cycle receipts",
};

type Card = {
  slug: string;
  name: string;
  office: string;
  party: string;
  state: string;
  region: string;
  receipts: string;
};

function cardFromApi(body: any): Card | null {
  if (!body || !body.slug) return null;
  const region = [body.state, body.district].filter(Boolean).join(" ");
  return {
    slug: body.slug,
    name: body.name || "",
    office: body.office || "",
    party: body.party || "",
    state: body.state || "",
    region,
    receipts: body.receipts || "",
  };
}

export default function ProfileCompare({
  slug,
  others,
}: {
  slug: string;
  others: { slug: string; name: string; office: string | null }[];
}) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState("");
  const [rows, setRows] = useState<ReturnType<typeof compareRows>>([]);
  const [error, setError] = useState("");
  const options = useMemo(() => others.filter((row) => row.slug !== slug), [others, slug]);

  useEffect(() => {
    const sync = () => {
      if (window.location.hash === "#compare") setOpen(true);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  if (!options.length) return null;

  async function runCompare(event: FormEvent) {
    event.preventDefault();
    if (!pick) return;
    setError("");
    try {
      const [left, right] = await Promise.all([
        fetch("/api/entry/" + encodeURIComponent(slug)).then((response) => response.json()),
        fetch("/api/entry/" + encodeURIComponent(pick)).then((response) => response.json()),
      ]);
      const cards = [cardFromApi(left), cardFromApi(right)].filter(Boolean) as Card[];
      setRows(compareRows([slug, pick], cards));
    } catch {
      setError("The comparison could not be loaded from the public teaser records.");
      setRows([]);
    }
  }

  return (
    <div className="profile-compare-wrap" id="compare">
      <button
        type="button"
        className="profile-compare-toggle"
        aria-expanded={open}
        aria-controls="compare-panel"
        onClick={() => setOpen((value) => !value)}
      >
        Compare
      </button>
      {open ? (
        <form className="profile-compare" id="compare-panel" onSubmit={runCompare}>
          <label>
            Compare with another official
            <select value={pick} onChange={(event) => setPick(event.target.value)} aria-label="Compare with another official">
              <option value="">Choose an official</option>
              {options.map((row) => (
                <option key={row.slug} value={row.slug}>{row.name}{row.office ? " · " + row.office : ""}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="console-btn" disabled={!pick}>Compare</button>
        </form>
      ) : null}
      {error ? <p className="hint">{error}</p> : null}
      {rows.length >= 2 ? (
        <div className="compare-table-wrap">
          <table className="compare-table">
            <caption>The same fields, in the order requested. No score, no rank, and no highlighted winner.</caption>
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
        </div>
      ) : null}
    </div>
  );
}
