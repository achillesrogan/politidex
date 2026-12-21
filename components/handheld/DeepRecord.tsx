"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { fmtDate } from "@/lib/dates";

import { missingFactLabel } from "@/lib/fact-gap.mjs";

import { MONEY_READING } from "@/lib/money-reading.mjs";

const SEGMENTS = 12;

function segmentsFilled(value: number | null, max: number) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || !max) return 0;
  return Math.max(1, Math.min(SEGMENTS, Math.round((amount / max) * SEGMENTS)));
}

type Cite = { source: string; retrieved: string; sourceName: string } | null;
type DeepPayload = {
  kind?: string | null;
  chamber?: string | null;
  stats: { label: string; display: string | null; raw: number | null; max: number; note?: string; applicable?: boolean; source?: string | null; retrieved?: string | null; sourceName?: string | null }[];
  posts: { name: string; role: string; cite: Cite }[];
  bills: { label: string; title: string | null; date: string | null; url: string | null; cite: Cite }[];
  givers: { name: string; amount: number; count: number; url: string | null; cite: Cite }[];
  career: { terms: { text: string; href: string; retrieved: string; sourceName: string }[]; priorRoles?: { text: string; href: string; retrieved: string; sourceName: string }[] } | null;
  note: { text: string; source: string | null; retrieved: string | null } | null;
};

type DeepStatus = "loading" | "ready" | "signin" | "missing";
type DeepState = { status: DeepStatus; data: DeepPayload | null; chamber?: string | null };

const DeepRecordContext = createContext<DeepState | null>(null);

const CONGRESS_TABS = [
  ["record", "Record"],
  ["path", "Path"],
  ["posts", "Posts"],
  ["bills", "Bills"],
  ["givers", "Givers"],
  ["note", "Note"],
] as const;

const EXECUTIVE_TABS = [
  ["record", "Record"],
  ["note", "Note"],
] as const;

function useDeepRecord(slug: string, chamber?: string | null): DeepState {
  const [status, setStatus] = useState<DeepStatus>("loading");
  const [data, setData] = useState<DeepPayload | null>(null);

  useEffect(() => {
    let cancel = false;
    fetch("/api/entry/" + encodeURIComponent(slug) + "/deep", { credentials: "same-origin" })
      .then(async (response) => {
        if (cancel) return;
        if (response.status === 401) {
          setStatus("signin");
          return;
        }
        if (!response.ok) {
          setStatus("missing");
          return;
        }
        setData(await response.json());
        setStatus("ready");
      })
      .catch(() => {
        if (!cancel) setStatus("missing");
      });
    return () => {
      cancel = true;
    };
  }, [slug]);

  return { status, data, chamber };
}

export function DeepRecordProvider({
  slug,
  chamber,
  children,
}: {
  slug: string;
  chamber?: string | null;
  children: ReactNode;
}) {
  const value = useDeepRecord(slug, chamber);
  return <DeepRecordContext.Provider value={value}>{children}</DeepRecordContext.Provider>;
}

function StatusBlock({ status }: { status: DeepStatus }) {
  if (status === "signin") {
    return (
      <section className="lcd lcd-data" aria-labelledby="deep-signin">
        <h2 id="deep-signin">Sign in to continue</h2>
        <p className="hint">Three records can be opened before an account is needed. Sign in to open more. This is not a score.</p>
        <p className="lede"><a className="console-btn" href="/?signin=1">Sign in</a></p>
      </section>
    );
  }
  return (
    <section className="lcd lcd-data">
      <p className="hint">{status === "missing" ? "The rest of this record is not available." : "The rest of this record loads in the browser."}</p>
    </section>
  );
}

export function DeepRecordPanel({
  panel,
  hidePriorRoles = false,
  showStatus = false,
}: {
  panel: "record" | "path" | "posts" | "bills" | "givers" | "note";
  hidePriorRoles?: boolean;
  showStatus?: boolean;
}) {
  const ctx = useContext(DeepRecordContext);
  if (!ctx) return null;
  if (ctx.status !== "ready" || !ctx.data) return showStatus ? <StatusBlock status={ctx.status} /> : null;
  return <PanelBody panel={panel} data={ctx.data} chamber={ctx.chamber} hidePriorRoles={hidePriorRoles} embedded />;
}

export default function DeepRecord({ slug, chamber }: { slug: string; chamber?: string | null }) {
  const state = useDeepRecord(slug, chamber);
  if (state.status !== "ready" || !state.data) return <StatusBlock status={state.status} />;
  const executive = chamber === "executive" || state.data.kind === "executive" || state.data.chamber === "executive";
  const tabs = executive ? EXECUTIVE_TABS : CONGRESS_TABS;
  return (
    <section className="lcd lcd-data">
      <ul className="tablist" role="tablist" aria-label="Entry sections">
        {tabs.map(([id, label], index) => (
          <li key={id} role="presentation">
            <button type="button" role="tab" id={"tab-" + id} aria-controls={"panel-" + id} aria-selected={index === 0 ? "true" : "false"} tabIndex={index === 0 ? 0 : -1}>{label}</button>
          </li>
        ))}
      </ul>
      <PanelBody panel="record" data={state.data} chamber={chamber} tabbed />
      {executive ? null : (
        <>
          <PanelBody panel="path" data={state.data} chamber={chamber} tabbed />
          <PanelBody panel="posts" data={state.data} chamber={chamber} tabbed />
          <PanelBody panel="bills" data={state.data} chamber={chamber} tabbed />
          <PanelBody panel="givers" data={state.data} chamber={chamber} tabbed />
        </>
      )}
      <PanelBody panel="note" data={state.data} chamber={chamber} tabbed />
    </section>
  );
}

function PanelBody({
  panel,
  data,
  chamber,
  hidePriorRoles = false,
  tabbed = false,
  embedded = false,
}: {
  panel: "record" | "path" | "posts" | "bills" | "givers" | "note";
  data: DeepPayload;
  chamber?: string | null;
  hidePriorRoles?: boolean;
  tabbed?: boolean;
  embedded?: boolean;
}) {
  const executive = chamber === "executive" || data.kind === "executive" || data.chamber === "executive";
  const priorRoles = (data.career && data.career.priorRoles) || [];
  const hidden = tabbed && panel !== "record";
  const wrap = (id: string, labelledBy: string, body: ReactNode) => {
    if (embedded) return <div className="deep-embed">{body}</div>;
    return (
      <div className="tab-panel" role="tabpanel" id={id} aria-labelledby={labelledBy} hidden={hidden || undefined}>
        {body}
      </div>
    );
  };

  if (panel === "record") {
    return wrap("panel-record", "tab-record", (
      <>
        <h2>{executive ? "Office record" : "Recorded figures"}</h2>
        <p className="hint">{executive ? "Office and branch from the official listing. Not scores, ratings, or ranks." : "Raw counts and dollar amounts. Not scores, ratings, or ranks."}</p>
        {executive ? null : MONEY_READING.map((line) => <p className="hint" key={line}>{line}</p>)}
        <div className="facts">
          {data.stats.map((stat) => <StatRow key={stat.label} stat={stat} bars={!executive} />)}
        </div>
        {executive && priorRoles.length && !hidePriorRoles ? <PriorRoles roles={priorRoles} /> : null}
      </>
    ));
  }
  if (panel === "path") {
    return wrap("panel-path", "tab-path", (
      <>
        <h2>Career path</h2>
        {data.career && data.career.terms.length ? (
          <ul className="posts">
            {data.career.terms.map((term) => (
              <li key={term.text} data-career-fact="" data-source={term.href} data-retrieved={term.retrieved}>{term.text} <a className="cite" href={term.href} rel="noopener noreferrer">source</a> <span className="cite">retrieved {fmtDate(term.retrieved)}</span></li>
            ))}
          </ul>
        ) : <p className="na">{missingFactLabel(undefined)}</p>}
        {priorRoles.length && !hidePriorRoles ? <PriorRoles roles={priorRoles} /> : null}
      </>
    ));
  }
  if (panel === "posts") {
    return wrap("panel-posts", "tab-posts", (
      <>
        <h2>Posts</h2>
        {data.posts.length ? (
          <ul className="posts">
            {data.posts.map((item) => <li key={item.name}><Cited cite={item.cite}>{item.role || "Member"}, {item.name}</Cited></li>)}
          </ul>
        ) : null}
      </>
    ));
  }
  if (panel === "bills") {
    return wrap("panel-bills", "tab-bills", (
      <>
        <h2>Recently listed sponsored bills, 119th Congress</h2>
        {data.bills.length ? (
          <ul className="bills">
            {data.bills.map((bill) => (
              <li key={bill.label}>
                <Cited cite={bill.cite}>{bill.url ? <a href={bill.url} rel="noopener noreferrer">{bill.label}</a> : bill.label} {bill.title || "Title not available"}</Cited>
              </li>
            ))}
          </ul>
        ) : <p className="na">Sponsored bills not available</p>}
      </>
    ));
  }
  if (panel === "givers") {
    return wrap("panel-givers", "tab-givers", (
      <>
        <h2>Top political-committee givers, 2025–26 cycle</h2>
        <p className="hint">Committee-level givers only. Individual donors are not shown.</p>
        {data.givers.length ? (
          <div className="pacs">
            {data.givers.map((giver) => (
              <div className="pac" key={giver.name}>
                <Cited cite={giver.cite}>{giver.url ? <a href={giver.url} rel="noopener noreferrer">{giver.name}</a> : giver.name} — {usd(giver.amount)}</Cited>
              </div>
            ))}
          </div>
        ) : <p className="na">Committee givers not available</p>}
      </>
    ));
  }
  return wrap("panel-note", "tab-note", (
    <>
      <h2>From the official record</h2>
      <p>{data.note && data.note.source && data.note.retrieved ? <span data-career-fact="" data-source={data.note.source} data-retrieved={data.note.retrieved}>{data.note.text} <a className="cite" href={data.note.source} rel="noopener noreferrer">source</a> <span className="cite">retrieved {fmtDate(data.note.retrieved)}</span></span> : data.note ? data.note.text : "A term restatement is not available."}</p>
    </>
  ));
}

function PriorRoles({ roles }: { roles: { text: string; href: string; retrieved: string; sourceName: string }[] }) {
  return (
    <div className="prior-roles">
      <h3>Before Government</h3>
      <p className="hint">Prior Roles lists only verified primary-source descriptions stored for this official.</p>
      <ul className="posts">
        {roles.map((role) => (
          <li key={role.text} data-career-fact="" data-source={role.href} data-retrieved={role.retrieved}>{role.text} <a className="cite" href={role.href} rel="noopener noreferrer">{role.sourceName || "source"}</a> <span className="cite">retrieved {fmtDate(role.retrieved)}</span></li>
        ))}
      </ul>
    </div>
  );
}

function Cited({ cite, children }: { cite: Cite; children: React.ReactNode }) {
  if (!cite) return <span>{children}</span>;
  return (
    <span>
      {children}{" "}
      <a className="cite" href={cite.source} rel="noopener noreferrer">{cite.sourceName || "source"}</a>
      {cite.retrieved ? <span className="cite"> retrieved {fmtDate(cite.retrieved)}</span> : null}
    </span>
  );
}

function StatRow({ stat, bars }: { stat: DeepPayload["stats"][number]; bars: boolean }) {
  if (stat.display == null) {
    return (
      <div className="fact">
        <div className="fact-label">{stat.label}</div>
        <div className="fact-value na">{missingFactLabel(stat.applicable)}</div>
      </div>
    );
  }
  const on = segmentsFilled(stat.raw, stat.max);
  const value = stat.source && stat.retrieved
    ? <span data-career-fact="" data-source={stat.source} data-retrieved={stat.retrieved}>{stat.display} <a className="cite" href={stat.source} rel="noopener noreferrer">source</a> <span className="cite">retrieved {fmtDate(stat.retrieved)}</span></span>
    : <span>{stat.display}</span>;
  return (
    <div className="fact">
      <div className="fact-label">{stat.label}</div>
      <div className="fact-value">{value}</div>
      {bars && stat.max ? <div className="segbar" aria-hidden="true">{Array.from({ length: SEGMENTS }, (_, i) => <i key={i} className={i < on ? "on" : ""} />)}</div> : null}
    </div>
  );
}

function usd(amount: number) {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
