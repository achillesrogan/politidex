"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { OfficialsReport, OfficialsReportEntry } from "@/lib/officials-report.mjs";
import { officialInitials, verifiedPortraitSrc } from "@/lib/geo-lookup.mjs";

const FOCUSABLE = "a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex='-1'])";

export default function OfficialsReportDialog({
  report,
  onClose,
}: {
  report: OfficialsReport;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const printRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const [mounted, setMounted] = useState(false);
  onCloseRef.current = onClose;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.classList.add("officials-report-open");
    printRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      const dialog = dialogRef.current;
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const nodes = [...dialog.querySelectorAll(FOCUSABLE)].filter((node) => node instanceof HTMLElement) as HTMLElement[];
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("officials-report-open");
      previousFocus.current?.focus();
    };
  }, [mounted]);

  if (!mounted) return null;

  return createPortal(
    <div className="officials-report-portal">
      <div className="officials-report-backdrop">
        <div
          className="officials-report"
          id="officials-report"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          ref={dialogRef}
        >
          <div className="officials-report-actions">
            <button type="button" className="chip" id="officials-report-print" ref={printRef} onClick={() => window.print()}>
              Print / Save as PDF
            </button>
            <button type="button" className="chip" id="officials-report-close" onClick={onClose}>
              Close
            </button>
          </div>
          <article className="officials-report-sheet">
            <header className="officials-report-header">
              <p className="officials-report-kicker">Politidex civic field guide</p>
              <h2 id={titleId}>{report.title}</h2>
              <p className="officials-report-scope">{report.scope.geographyLabel}</p>
              <p className="officials-report-date">Generated {report.generatedAtDisplay}</p>
              {report.coverageNotes.map((note) => (
                <p key={note} className="officials-report-note">{note}</p>
              ))}
            </header>
            <ReportSection title="Federal" headingId="officials-report-federal" entries={report.sections.federal} empty="Current federal officials are not in this checkout." />
            <ReportSection title="State" headingId="officials-report-state" entries={report.sections.state} empty="Current state officials are not in this checkout." />
            <ReportSection title="Local" headingId="officials-report-local" entries={report.sections.local} empty="Current local officials are not in this checkout." />
            {report.sections.electionOffices?.length ? (
              <ReportSection title="Election Offices" headingId="officials-report-elections" entries={report.sections.electionOffices} />
            ) : null}
            {report.sections.candidates?.length ? (
              <ReportSection
                title={report.candidateSectionTitle || "Federal Candidates"}
                headingId="officials-report-candidates"
                entries={report.sections.candidates}
              />
            ) : null}
            <footer className="officials-report-footer">
              <p>{report.disclaimer}</p>
              <p>Primary sources: {report.sources.join(" · ")}</p>
            </footer>
          </article>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ReportSection({
  title,
  headingId,
  entries,
  empty,
}: {
  title: string;
  headingId: string;
  entries: OfficialsReportEntry[];
  empty?: string;
}) {
  if (!entries.length && !empty) return null;
  return (
    <section className="officials-report-section" aria-labelledby={headingId}>
      <h3 id={headingId}>{title}</h3>
      {!entries.length ? <p className="officials-report-note">{empty}</p> : (
        <ul className="officials-report-list">
          {entries.map((entry) => (
            <li key={(entry.slug || entry.sourceUrl || entry.name) + entry.role} className="officials-report-card">
              <ReportPortrait name={entry.name} portrait={entry.portrait} initials={entry.initials} />
              <div className="officials-report-copy">
                <p className="officials-report-name">
                  {entry.profilePath ? <a href={entry.profilePath}>{entry.name}</a> : entry.name}
                </p>
                <p className="officials-report-role">
                  {[entry.role, entry.party, entry.district || entry.jurisdiction].filter(Boolean).join(" · ")}
                </p>
                {entry.summaryLines.map((line) => (
                  <p key={line} className="officials-report-line">{line}</p>
                ))}
                {entry.sourceUrl ? (
                  <p className="officials-report-source">
                    Official source: <a href={entry.sourceUrl} rel="noopener noreferrer">{entry.sourceUrl}</a>
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReportPortrait({ name, portrait, initials }: { name: string; portrait: string | null; initials: string }) {
  const src = verifiedPortraitSrc(portrait);
  const [failed, setFailed] = useState(false);
  const show = Boolean(src) && !failed;
  return (
    <span className="officials-report-thumb">
      {show ? (
        <img
          src={src || undefined}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="officials-report-monogram" aria-hidden="true">{initials || officialInitials(name)}</span>
      )}
    </span>
  );
}
