import { hasHeadlineItems } from "@/lib/headlines.mjs";
import { SITE } from "@/lib/site";
export default function Footer() {
  return (
    <footer className="mt-16 border-t-4 border-double border-[var(--color-ink)] bg-[var(--color-paper-2)]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 grid gap-8 sm:grid-cols-2">
        <div>
          <div className="font-display text-2xl font-black masthead-shadow">POLITIDEX</div>
          <p className="mt-2 text-[var(--color-muted)]">Open-source, non-profit, public-interest research. Every fact links to a public record. Code is licensed under AGPL-3.0; original data compilations under CC BY 4.0 where source terms allow.</p>
          <p className="mt-2"><a className="link" href="https://github.com/achillesrogan/politidex" rel="noopener noreferrer">Source code on GitHub</a></p>
          <p className="mt-2"><a className="link" href="/about">About</a> · <a className="link" href="/methodology">Methodology</a> · <a className="link" href="/corrections">Corrections</a> · <a className="link" href="/data-sources">Data sources</a></p>
          <p className="mt-2"><a className="link" href="/privacy">Privacy</a> · <a className="link" href="/terms">Terms</a> · <a className="link" href="/definitions">Definitions</a></p>
        </div>
        {hasHeadlineItems() ? <p><a className="link" href="/rss/headlines.xml">Headlines</a></p> : null}
        <div>
          <h2 className="tag mb-2">Contact</h2>
          <p>Editorial: <a className="link" href={`mailto:${SITE.editorEmail}`}>{SITE.editorEmail}</a></p>
          <p>Corrections: <a className="link" href={`mailto:${SITE.correctionsEmail}`}>{SITE.correctionsEmail}</a></p>
          <p className="mt-2 text-sm text-[var(--color-muted)]">No physical office. We do not accept tips containing private personal information about non-public individuals.</p>
        </div>
      </div>
      <div className="border-t border-[var(--color-rule)] text-center text-sm py-4 text-[var(--color-muted)]">
        © {new Date().getFullYear()} Politidex contributors · Code AGPL-3.0 · Original data compilations CC BY 4.0 where source terms allow
      </div>
    </footer>
  );
}
