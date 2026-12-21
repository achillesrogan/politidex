"use client";

import { useEffect, useMemo, useState } from "react";
import { fmtDate } from "@/lib/dates";
import RecordPopover from "@/components/RecordPopover";
import {
  FLOW_LEGEND,
  FLOW_PALETTE,
  FUNGIBILITY_NOTE,
  INDIVIDUALS_NOTE,
  OTHER_NOTE,
  applyFilters,
  barPercent,
  buildVisible,
  entityFacts,
  formatMoney,
  dollarsToCents,
  officialSourceHref,
  plainCommitteeKind,
  statedPurposeLine,
  httpsPageHref,
  presentCommittees,
  purposeCodes,
  shardUrl,
} from "@/lib/moneyflow-ui.mjs";

type Source = {
  source_name: string;
  source_url: string;
  retrieved_at?: string;
  excerpt: string;
  text?: string;
  check?: { image_number?: string | null; sample_image_number?: string | null; sub_id?: string | null; sample_sub_id?: string | null; sample_filing_id?: string | null; filing_id?: string | null };
};
type Committee = { committee_id: string; name: string; party?: string | null; official_total_out: string; coverage_end?: string | null; selection_rule?: string };
type Card = { source: Source; title: string; bucketNote: string | null; profile: any; purposeEntry: any } | null;

const KINDS = ["any", "party", "committee", "candidate_committee", "business", "residual"];
const TOP_N = 8;

function filingBits(source: Source) {
  const check = source.check || {};
  const image = check.sample_image_number || check.image_number;
  const sub = check.sample_sub_id || check.sub_id;
  const filing = check.sample_filing_id || check.filing_id;
  return [
    image ? `Image ${image}` : "",
    sub ? `Record number ${sub}` : "",
    filing ? `Filing ${filing}` : "",
  ].filter(Boolean);
}

export default function MoneyFlowExplorer({ note, cycle }: { note: string; cycle: number }) {
  const fungibility = note || FUNGIBILITY_NOTE;
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [purposes, setPurposes] = useState<Record<string, any>>({});
  const [shards, setShards] = useState<Record<string, any>>({});
  const [active, setActive] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [minDollars, setMinDollars] = useState("");
  const [kind, setKind] = useState("any");
  const [purpose, setPurpose] = useState("any");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [card, setCard] = useState<Card>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [error, setError] = useState("");
  const loaded = useMemo(() => new Map(Object.entries(shards)), [shards]);
  const shardIds = useMemo(() => new Set(committees.map((c) => c.committee_id)), [committees]);
  const ordered = useMemo(() => presentCommittees(committees), [committees]);

  useEffect(() => {
    let cancel = false;
    fetch("/api/moneyflow")
      .then((r) => r.json())
      .then((body) => {
        if (!cancel) {
          setCommittees(body.committees || []);
          setPurposes(body.purposes || {});
        }
      })
      .catch(() => {
        if (!cancel) setError("The committee list could not be loaded.");
      });
    return () => {
      cancel = true;
    };
  }, []);

  async function openCommittee(id: string) {
    setActive(id);
    setSelectedKey("");
    setExpanded([]);
    setPurpose("any");
    setQuery("");
    setShowAll(false);
    setError("");
    if (shards[id]) return;
    const url = shardUrl(id);
    if (!url) return;
    const res = await fetch(url);
    if (!res.ok) {
      setError("This committee's reported outflows are not in the pilot set.");
      return;
    }
    const shard = await res.json();
    setShards((prev) => ({ ...prev, [id]: shard }));
  }

  async function toggle(row: any) {
    if (!row.expandable || !row.officialId) return;
    const open = expanded.includes(row.key);
    setExpanded(open ? expanded.filter((k) => k !== row.key) : expanded.concat(row.key));
    if (open || shards[row.officialId]) return;
    const url = shardUrl(row.officialId);
    if (!url) return;
    const res = await fetch(url);
    if (!res.ok) return;
    const shard = await res.json();
    setShards((prev) => ({ ...prev, [row.officialId]: shard }));
  }

  function showRecord(source: Source, title: string, bucketNote: string | null, profile?: any, event?: { clientX?: number; clientY?: number }, purposeEntry?: any) {
    if (!source?.source_url || !source.excerpt) return;
    if (event && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
      setAnchor({ x: event.clientX as number, y: event.clientY as number });
    }
    setCard({ source, title, bucketNote, profile: profile || null, purposeEntry: purposeEntry || null });
  }

  const shard = active ? shards[active] : null;
  const filters = { minCents: dollarsToCents(minDollars), kind, purpose, cycle };
  const view = shard ? buildVisible(shard, { filters, expanded: new Set(expanded), loaded, shardIds, purposes }) : null;
  const codes = shard ? purposeCodes(shard.children || []) : [];
  const children = view?.children || [];
  const needle = query.trim().toLowerCase();
  const matched = children.filter((row: any) => !needle || String(row.name || "").toLowerCase().includes(needle));
  const shownRows = showAll ? matched : matched.slice(0, TOP_N);
  const selected = matched.find((row: any) => row.key === selectedKey) || shownRows[0] || null;
  const maxCents = Math.max(...matched.map((row: any) => row.amountCents || 0), 1);
  const available = shard
    ? applyFilters(shard.children || [], filters).filter((ch: any) => ch?.node?.source?.source_url && ch?.edge?.source?.source_url).length
    : 0;

  return (
    <div className="moneyflow">
      <aside className="moneyflow-note" role="note">{fungibility}</aside>
      <p className="moneyflow-depth">
        Choose a committee, then a reported outflow. The first list shows the largest rows. A recipient that has its own record can be opened beside the list.
      </p>
      <form className="moneyflow-filters" onSubmit={(e) => e.preventDefault()}>
        <label>Cycle
          <select value={String(cycle)} onChange={() => undefined} aria-label="Cycle">
            <option value={String(cycle)}>{cycle}</option>
          </select>
        </label>
        <label>Minimum amount
          <input inputMode="decimal" value={minDollars} placeholder="0" aria-label="Minimum amount" onChange={(e) => setMinDollars(e.target.value)} />
        </label>
        <label>Kind
          <select value={kind} aria-label="Kind" onChange={(e) => setKind(e.target.value)}>
            {KINDS.map((k) => <option key={k} value={k}>{k === "any" ? "Any kind" : k.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <label>Purpose code
          <select value={purpose} aria-label="Purpose code" onChange={(e) => setPurpose(e.target.value)}>
            <option value="any">Any purpose code</option>
            {codes.map((code: string) => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
        <label>Search recipients
          <input value={query} aria-label="Search recipients" onChange={(e) => setQuery(e.target.value)} placeholder="Name" />
        </label>
      </form>
      <p className="moneyflow-filter-note">Filters hide rows at each level. Hidden rows are not a new total.</p>

      <div className="moneyflow-split">
        <div className="moneyflow-master">
          <div className="moneyflow-starts" role="group" aria-label="Starting committees">
            {ordered.map((c: Committee & { controlClass: string }) => (
              <button
                key={c.committee_id}
                type="button"
                className={c.controlClass + (active === c.committee_id ? " is-active" : "")}
                aria-pressed={active === c.committee_id}
                onClick={() => openCommittee(c.committee_id)}
              >
                <span className="moneyflow-start-name">{c.name}</span>
                <span className="moneyflow-start-meta">{c.party ? `Party code ${c.party}` : "No party code"} · {formatMoney(c.official_total_out)}</span>
              </button>
            ))}
          </div>
          {error ? <p className="moneyflow-error" role="status">{error}</p> : null}
          {view ? (
            <section className="moneyflow-stage" aria-label="Reported money out">
              <p className="moneyflow-count">Showing {shownRows.length} of {matched.length} matching rows ({available} reported outflows at this level). Official total out {formatMoney(view.amount)}.</p>
              <div className="moneyflow-legend">
                <p>{INDIVIDUALS_NOTE}</p>
                <p>{OTHER_NOTE}</p>
                <p>Bar length follows the reported amount. The amount is also written as text. The same colors are used for every committee.</p>
                <ul className="moneyflow-key" aria-label="Colors by reported kind">
                  {FLOW_LEGEND.map((item) => (
                    <li key={item.id}>
                      <span className="moneyflow-swatch" style={{ background: item.color }} aria-hidden="true" />
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="moneyflow-chips" role="group" aria-label="Kind filters">
                {KINDS.map((k) => (
                  <button key={k} type="button" className={kind === k ? "moneyflow-chip is-active" : "moneyflow-chip"} aria-pressed={kind === k} onClick={() => setKind(k)}>
                    {k === "any" ? "Any kind" : k.replaceAll("_", " ")}
                  </button>
                ))}
              </div>
              <ul className="moneyflow-rows">
                {shownRows.map((row: any) => {
                  const color = FLOW_PALETTE[row.flow]?.color || FLOW_PALETTE.account.color;
                  return (
                    <li key={row.key}>
                      <button
                        type="button"
                        className={selected && selected.key === row.key ? "moneyflow-row is-active" : "moneyflow-row"}
                        aria-pressed={selected ? selected.key === row.key : false}
                        onClick={() => setSelectedKey(row.key)}
                      >
                        <span className="moneyflow-row-name">{row.name}</span>
                        <span className="moneyflow-row-amt">{formatMoney(row.amount)}</span>
                        <span className="moneyflow-bar" aria-hidden="true">
                          <span style={{ width: `${barPercent(row.amountCents, maxCents)}%`, background: color }} />
                        </span>
                        <span className="moneyflow-bar-label">Relative to the largest amount in this list</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {matched.length > TOP_N && !showAll ? (
                <button type="button" className="moneyflow-text-btn" onClick={() => setShowAll(true)}>Show {matched.length - TOP_N} more</button>
              ) : null}
            </section>
          ) : null}
        </div>
        <aside className="moneyflow-detail" aria-live="polite">
          {selected ? (
            <>
              <p className="tag moneyflow-kicker">{plainCommitteeKind(selected.profile) || selected.edgeKind || "Reported outflow"}</p>
              <h2 className="font-display text-2xl font-bold mt-1">{selected.name}</h2>
              <p className="moneyflow-node-amt">{formatMoney(selected.amount)}{selected.edgeKind ? ` · ${selected.edgeKind}` : ""}{selected.terminalLabel ? ` · ${selected.terminalLabel}` : ""}</p>
              {statedPurposeLine(selected.statedPurpose) ? <p className="moneyflow-purpose">{statedPurposeLine(selected.statedPurpose)?.text}</p> : null}
              {selected.bucketNote ? <p className="moneyflow-bucket-note">{selected.bucketNote}</p> : null}
              <p className="mt-3">
                <button type="button" className="moneyflow-record" onClick={(event) => showRecord(selected.edgeSource || selected.nodeSource, selected.edgeKind || selected.name, selected.bucketNote, selected.profile, event, selected.statedPurpose)}>Record</button>
                {selected.expandable ? (
                  <button type="button" className="moneyflow-text-btn" aria-expanded={selected.expanded ? "true" : "false"} onClick={() => toggle(selected)}>
                    {selected.expanded ? "Hide reported outflows" : "Show reported outflows"}
                  </button>
                ) : null}
              </p>
              {selected.expanded && selected.children && selected.children.length ? (
                <ul className="moneyflow-rows">
                  {selected.children.slice(0, TOP_N).map((child: any) => (
                    <li key={child.key}>
                      <button type="button" className="moneyflow-row" onClick={() => setSelectedKey(child.key)}>
                        <span className="moneyflow-row-name">{child.name}</span>
                        <span className="moneyflow-row-amt">{formatMoney(child.amount)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            <p className="hint">Choose a committee to pin its reported outflows here.</p>
          )}
        </aside>
      </div>

      <RecordPopover open={Boolean(card)} anchor={anchor} onClose={() => setCard(null)}>
        {card ? (
          <div>
            <p className="tag moneyflow-kicker">Official record</p>
            <h3 className="font-display text-xl font-bold mt-1">{card.title}</h3>
            <p className="moneyflow-note mt-3" role="note">{fungibility}</p>
            {card.bucketNote ? <p className="mt-3">{card.bucketNote}</p> : null}
            {statedPurposeLine(card.purposeEntry) ? (
              <section className="mt-3">
                <h4 className="tag">What it exists for</h4>
                <p>{statedPurposeLine(card.purposeEntry)?.text}</p>
                {statedPurposeLine(card.purposeEntry)?.source ? (
                  <p className="mt-1 text-sm">
                    {statedPurposeLine(card.purposeEntry)?.source.source_name}
                    {statedPurposeLine(card.purposeEntry)?.source.retrieved_at ? ` · retrieved ${fmtDate(statedPurposeLine(card.purposeEntry)?.source.retrieved_at)}` : ""}
                    {" · "}
                    {httpsPageHref(statedPurposeLine(card.purposeEntry)?.source.source_url)
                      ? <a className="link" href={httpsPageHref(statedPurposeLine(card.purposeEntry)?.source.source_url) || undefined} rel="noopener noreferrer">Source page</a>
                      : statedPurposeLine(card.purposeEntry)?.source.source_url}
                  </p>
                ) : null}
              </section>
            ) : null}
            {entityFacts(card.profile).length ? (
              <ul className="moneyflow-facts">
                {entityFacts(card.profile).map((fact) => (
                  <li key={fact.label}>
                    <span className="tag">{fact.label}</span>
                    <p>{fact.text}</p>
                    {officialSourceHref(fact.href)
                      ? <a className="link" href={officialSourceHref(fact.href) || undefined} rel="noopener noreferrer">{fact.linkLabel}</a>
                      : <span>{fact.linkLabel}</span>}
                  </li>
                ))}
              </ul>
            ) : null}
            {card.profile?.source?.excerpt ? (
              <blockquote className="mt-2 text-sm border-l-2 border-[var(--color-rule)] pl-3">{card.profile.source.excerpt}</blockquote>
            ) : null}
            <p className="mt-3">{card.source.text || card.source.excerpt}</p>
            <ul className="mt-3 text-sm text-[var(--color-muted)]">
              {filingBits(card.source).map((bit) => <li key={bit}>{bit}</li>)}
            </ul>
            <p className="mt-3 text-sm">Source: {card.source.source_name}{card.source.retrieved_at ? ` · retrieved ${fmtDate(card.source.retrieved_at)}` : ""}</p>
            <blockquote className="mt-2 text-sm border-l-2 border-[var(--color-rule)] pl-3">{card.source.excerpt}</blockquote>
            {officialSourceHref(card.source.source_url)
              ? <p className="mt-2 text-sm"><a className="link" href={officialSourceHref(card.source.source_url) || undefined} rel="noopener noreferrer">Open the cited source</a></p>
              : card.source.source_url
                ? <p className="mt-2 text-sm">{card.source.source_url}</p>
                : null}
          </div>
        ) : null}
      </RecordPopover>
    </div>
  );
}
