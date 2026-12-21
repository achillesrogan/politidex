"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

export default function ProfileCompare({
  slug,
  others,
}: {
  slug: string;
  others: { slug: string; name: string; office: string | null }[];
}) {
  const router = useRouter();
  const [pick, setPick] = useState("");
  const options = useMemo(() => others.filter((row) => row.slug !== slug), [others, slug]);
  if (!options.length) return null;
  return (
    <form
      className="profile-compare"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pick) return;
        router.push("/compare?who=" + encodeURIComponent(slug) + "," + encodeURIComponent(pick));
      }}
    >
      <label>
        Compare with...
        <select value={pick} onChange={(event) => setPick(event.target.value)} aria-label="Compare with another official">
          <option value="">Choose an official</option>
          {options.map((row) => (
            <option key={row.slug} value={row.slug}>{row.name}{row.office ? " · " + row.office : ""}</option>
          ))}
        </select>
      </label>
      <button type="submit" className="console-btn" disabled={!pick}>Compare</button>
    </form>
  );
}
