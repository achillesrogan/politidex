import Link from "next/link";
import Fact from "@/components/Fact";
import { fmtUSD, claims as allClaims } from "@/lib/data";
import { PATCH_BAR_NOTE, PATCH_HEADING, PATCH_NOTE, backerPatches } from "@/lib/backer-patches.mjs";

export default function BackerPatchGrid({ profile }: { profile: any }) {
  const patches = backerPatches(profile, allClaims());
  if (!patches.length) return null;
  return (
    <section className="lcd profile-section patch-strip" id="backers" aria-labelledby="backers-heading">
      <h2 id="backers-heading">{PATCH_HEADING}</h2>
      <p className="hint">{PATCH_NOTE}</p>
      <p className="hint">{PATCH_BAR_NOTE}</p>
      <ul className="patch-grid">
        {patches.map((patch) => {
          const amountText = patch.amount > 0
            ? fmtUSD(patch.amount)
            : `${patch.filings || 0} matched ${(patch.filings || 0) === 1 ? "filing" : "filings"}`;
          return (
            <li key={patch.id} className="patch-tile">
              <span className="patch-mark" aria-hidden="true">{patch.category.slice(0, 1)}</span>
              <p className="patch-name">
                {patch.orgSlug ? <Link href={`/org/${patch.orgSlug}`}>{patch.name}</Link> : patch.name}
              </p>
              <span className="patch-tag">{patch.category}</span>
              {patch.description ? <p className="patch-desc" data-org-desc="">{patch.description}</p> : null}
              <Fact claim={patch.claim} className="patch-amt tabular-nums">{amountText}</Fact>
              <span className="patch-bar" aria-hidden="true">
                <span style={{ width: `${patch.bar}%` }} />
              </span>
              <span className="patch-bar-label">{patch.barLabel}</span>
              {patch.sourceHref ? (
                <a className="cite patch-source" href={patch.sourceHref} rel="noopener noreferrer">Primary-source filing</a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
