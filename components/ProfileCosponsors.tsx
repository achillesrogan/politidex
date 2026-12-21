import Link from "next/link";
import Fact from "@/components/Fact";
import { verified } from "@/lib/data";

export default function ProfileCosponsors({ rows }: { rows: any[] }) {
  const listed = (rows || []).filter((row) => verified(row.claim) && row.partner_name);
  if (!listed.length) return null;
  return (
    <section className="lcd profile-section" id="cosponsors" aria-labelledby="cosponsors-heading">
      <h2 id="cosponsors-heading">Cosponsorship partners</h2>
      <p className="hint">Counts are 119th Congress bills this official cosponsored that the named partner sponsored, within each member’s listed items. A connection documents a fact; it does not by itself imply coordination, influence, or wrongdoing.</p>
      <ul className="vote-list">
        {listed.map((row) => (
          <li key={row.claim}>
            <Fact claim={row.claim}>
              {row.partner_slug ? <Link href={"/p/" + row.partner_slug}>{row.partner_name}</Link> : row.partner_name}
              {" — "}
              {row.count} {row.count === 1 ? "bill" : "bills"}
            </Fact>
          </li>
        ))}
      </ul>
    </section>
  );
}
