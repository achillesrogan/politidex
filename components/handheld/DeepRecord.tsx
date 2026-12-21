"use client";

import { useEffect, useState } from "react";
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

export default function DeepRecord({ slug, chamber }: { slug: string; chamber?: string | null }) {
  const [status, setStatus] = useState<"loading" | "ready" | "signin" | "missing">("loading");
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

  if (status === "signin") {
    return (
      <section className="lcd lcd-data" aria-labelledby="deep-signin">
        <h2 id="deep-signin">Sign in to continue</h2>
        <p className="hint">Three records can be opened before an account is needed. Sign in to open more. This is not a score.</p>
        <p className="lede"><a className="console-btn" href="/?signin=1">Sign in</a></p>
      </section>
    );
  }
  if (status !== "ready" || !data) {
    return (
      <section className="lcd lcd-data">
        <p className="hint">{status === "missing" ? "The rest of this record is not available." : "The rest of this record loads in the browser."}</p>
      </section>
    );
  }
  const executive = chamber === "executive" || data.kind === "executive" || data.chamber === "executive";
  const priorRoles = (data.career && data.career.priorRoles) || [];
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
      <div className="tab-panel" role="tabpanel" id="panel-record" aria-labelledby="tab-record">
        <h2>{executive ? "Office record" : "Recorded figures"}</h2>
        <p className="hint">{executive ? "Office and branch from the official listing. Not scores, ratings, or ranks." : "Raw counts and dollar amounts. Not scores, ratings, or ranks."}</p>
        {executive ? null : MONEY_READING.map((line) => <p className="hint" key={line}>{line}</p>)}
        <div className="facts">
          {data.stats.map((stat) => <StatRow key={stat.label} stat={stat} bars={!executive} />)}
        </div>
        {executive && priorRoles.length ? (
          <div className="prior-roles">
            <h3>Before Government</h3>
            <p className="hint">Prior Roles lists only verified primary-source descriptions stored for this official.</p>
            <ul className="posts">
              {priorRoles.map((role) => (
                <li key={role.text} data-career-fact="" data-source={role.href} data-retrieved={role.retrieved}>{role.text} <a className="cite" href={role.href} rel="noopener noreferrer">{role.sourceName || "source"}</a> <span className="cite">retrieved {fmtDate(role.retrieved)}</span></li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {executive ? null : (
        <>
          <div className="tab-panel" role="tabpanel" id="panel-path" aria-labelledby="tab-path" hidden>
            <h2>Career path</h2>
            {data.career && data.career.terms.length ? (
              <ul className="posts">
                {data.career.terms.map((term) => (
                  <li key={term.text} data-career-fact="" data-source={term.href} data-retrieved={term.retrieved}>{term.text} <a className="cite" href={term.href} rel="noopener noreferrer">source</a> <span className="cite">retrieved {fmtDate(term.retrieved)}</span></li>
                ))}
              </ul>
            ) : <p className="na">{missingFactLabel(undefined)}</p>}
            {priorRoles.length ? (
              <div className="prior-roles">
                <h3>Before Government</h3>
                <p className="hint">Prior Roles lists only verified primary-source descriptions stored for this official.</p>
                <ul className="posts">
                  {priorRoles.map((role) => (
                    <li key={role.text} data-career-fact="" data-source={role.href} data-retrieved={role.retrieved}>{role.text} <a className="cite" href={role.href} rel="noopener noreferrer">{role.sourceName || "source"}</a> <span className="cite">retrieved {fmtDate(role.retrieved)}</span></li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          {executive ? null : (
            <>
              <div className="tab-panel" role="tabpanel" id="panel-posts" aria-labelledby="tab-posts" hidden>
                <h2>Posts</h2>
                {data.posts.length ? (
                  <ul className="posts">
                    {data.posts.map((item) => <li key={item.name}><Cited cite={item.cite}>{item.role || "Member"}, {item.name}</Cited></li>)}
                  </ul>
                ) : null}
              </div>
              <div className="tab-panel" role="tabpanel" id="panel-bills" aria-labelledby="tab-bills" hidden>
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
              </div>
              <div className="tab-panel" role="tabpanel" id="panel-givers" aria-labelledby="tab-givers" hidden>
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
              </div>
            </>
          )}
        </>
      )}
      <div className="tab-panel" role="tabpanel" id="panel-note" aria-labelledby="tab-note" hidden>
        <h2>From the official record</h2>
        <p>{data.note && data.note.source && data.note.retrieved ? <span data-career-fact="" data-source={data.note.source} data-retrieved={data.note.retrieved}>{data.note.text} <a className="cite" href={data.note.source} rel="noopener noreferrer">source</a> <span className="cite">retrieved {fmtDate(data.note.retrieved)}</span></span> : data.note ? data.note.text : "A term restatement is not available."}</p>
      </div>
    </section>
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
