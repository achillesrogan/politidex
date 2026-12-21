"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { MONEY_TOP_N, PROFILE_MONEY_NOTE, filterMoneyRows, moneyCategories } from "@/lib/profile-money.mjs";
import { MONEY_READING } from "@/lib/money-reading.mjs";

type Row = {
  id: string;
  group: string;
  name: string;
  officialName?: string;
  amount: number;
  category: string;
  claim: string;
  orgSlug?: string | null;
  sourceHref?: string | null;
  officialId?: string | null;
  recipientName?: string | null;
  description?: string | null;
  bar: number;
};

type Buckets = { sources: Row[]; committees: Row[]; recipients: Row[] };

const GROUPS = [
  ["sources", "Funding sources"],
  ["committees", "Committees"],
  ["recipients", "Recipients"],
] as const;

function usd(amount: number) {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export default function ProfileMoneyFlow({ buckets }: { buckets: Buckets }) {
  const [group, setGroup] = useState<(typeof GROUPS)[number][0]>("sources");
  const [category, setCategory] = useState("any");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const categories = useMemo(() => moneyCategories(buckets), [buckets]);
  const visible = filterMoneyRows(buckets[group] || [], { query, category, limit: MONEY_TOP_N, expanded });
  const active = (buckets[group] || []).find((row) => row.id === selected) || visible.rows[0] || null;
  const hasAny = GROUPS.some(([id]) => (buckets[id] || []).length);

  if (!hasAny) return null;

  return (
    <section className="lcd profile-section" id="money-flow" aria-labelledby="money-flow-heading">
      <h2 id="money-flow-heading">Money Flow</h2>
      <p className="hint">{PROFILE_MONEY_NOTE}</p>
      <p className="hint">Bar length: relative to the largest filed dollar amount in the selected list. Not a score or rank.</p>
      {MONEY_READING.map((line) => <p className="hint" key={line}>{line}</p>)}
      <p className="hint">A repeated FEC transaction ID (SUB_ID) counts once. Zero-dollar rows are excluded. Type 42 recount-account disbursements are included. Negative rows are netted.</p>
      <div className="flow-split">
        <div className="flow-master">
          <div className="flow-chips" role="tablist" aria-label="Money flow lists">
            {GROUPS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={group === id}
                className={group === id ? "chip is-on" : "chip"}
                onClick={() => { setGroup(id); setSelected(null); setExpanded(false); }}
              >
                {label}{(buckets[id] || []).length ? ` (${buckets[id].length})` : ""}
              </button>
            ))}
          </div>
          <div className="flow-chips" role="group" aria-label="Category filters">
            <button type="button" className={category === "any" ? "chip is-on" : "chip"} onClick={() => setCategory("any")}>Any category</button>
            {categories.map((item) => (
              <button key={item} type="button" className={category === item ? "chip is-on" : "chip"} onClick={() => setCategory(item)}>{item}</button>
            ))}
          </div>
          <label className="flow-search">
            Search this list
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Organization name" />
          </label>
          {visible.rows.length ? (
            <ul className="flow-rows">
              {visible.rows.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className={active && active.id === row.id ? "flow-row is-on" : "flow-row"}
                    aria-pressed={active ? active.id === row.id : false}
                    onClick={() => setSelected(row.id)}
                  >
                    <span className="flow-row-name">{row.name}</span>
                    <span className="flow-row-amt tabular-nums">{usd(row.amount)}</span>
                    <span className="flow-bar" aria-hidden="true"><span style={{ width: `${row.bar}%` }} /></span>
                    <span className="flow-bar-label">Relative to the largest amount in this list</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">No rows in this list match the current filter.</p>
          )}
          {visible.hidden ? (
            <button type="button" className="console-btn" onClick={() => setExpanded(true)}>Show {visible.hidden} more</button>
          ) : null}
        </div>
        <div className="flow-detail" aria-live="polite">
          {active ? (
            <>
              <p className="tag">{active.category}</p>
              <h3>{active.name}</h3>
              {active.orgSlug && active.description ? <p className="hint" data-org-desc="">{active.description}</p> : null}
              <p className="tabular-nums">{usd(active.amount)}</p>
              <p className="hint">Filed amount from the official record listed for this row.</p>
              <span data-fact="" data-claim={active.claim} className="flow-claim">Verified filing row</span>
              {active.orgSlug ? <p><Link className="console-btn" href={`/org/${active.orgSlug}`}>Organization record</Link></p> : null}
              {active.sourceHref ? <p><a className="cite" href={active.sourceHref} rel="noopener noreferrer">Primary-source filing</a></p> : null}
              {active.recipientName ? <p className="hint">Recipient named on the filing: {active.recipientName}</p> : null}
            </>
          ) : (
            <p className="hint">Select a row to read the filed amount and source.</p>
          )}
        </div>
      </div>
    </section>
  );
}
