import { cache } from "react";
import { verified } from "@/lib/data";
import { UNVERIFIED_FACT } from "@/lib/fact-gap.mjs";
import { uniqueFactAnchor } from "@/lib/fact-anchor.mjs";
import { fmtDate } from "@/lib/dates";
import { badgeForClaim } from "@/lib/entity-registry.mjs";
import { renderedSourceHref } from "@/lib/source-href.mjs";
import ConfidenceBadge from "@/components/ConfidenceBadge";

const factIdCounts = cache(() => new Map<string, number>());

/** Renders children only when the claim passed verification. Every rendered fact carries data-claim for the CI check. */
export default function Fact({ claim, children, as = "span", className }: { claim?: string | null; children: React.ReactNode; as?: "span" | "div" | "li" | "td"; className?: string }) {
  const c = verified(claim);
  const href = renderedSourceHref(c);
  if (!c || !href) return <span className="na">{UNVERIFIED_FACT}</span>;
  const Tag = as as any;
  const when = fmtDate(c.retrieved_at);
  return (
    <Tag id={uniqueFactAnchor(c.id, factIdCounts())} data-fact="" data-claim={c.id} className={className}>
      {children}
      <span className="fact-source">
        <a className="cite" href={href} rel="noopener noreferrer" title={`${c.source_name} — retrieved ${when} — “${c.excerpt}”`}>[source]</a>
        {when ? <span className="cite"> retrieved {when}</span> : null}
        <ConfidenceBadge badge={badgeForClaim(c)} />
      </span>
    </Tag>
  );
}
