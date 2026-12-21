"use client";

import { useEffect, useMemo, useState } from "react";

export default function OrgRecipientFilters({
  parties,
  chambers,
}: {
  parties: string[];
  chambers: string[];
}) {
  const [query, setQuery] = useState("");
  const [party, setParty] = useState("");
  const [chamber, setChamber] = useState("");
  const [sort, setSort] = useState("amount");
  const partyOptions = useMemo(() => parties.filter(Boolean), [parties]);
  const chamberOptions = useMemo(() => chambers.filter(Boolean), [chambers]);

  useEffect(() => {
    const list = document.querySelector("[data-org-recipient-list]");
    if (!list) return;
    const rows = [...list.querySelectorAll<HTMLElement>("[data-org-recipient]")];
    const needle = query.trim().toLowerCase();
    const visible = rows.filter((row) => {
      const name = (row.dataset.name || "").toLowerCase();
      if (needle && !name.includes(needle)) return false;
      if (party && row.dataset.party !== party) return false;
      if (chamber && row.dataset.chamber !== chamber) return false;
      return true;
    });
    for (const row of rows) row.hidden = !visible.includes(row);
    visible.sort((a, b) => {
      if (sort === "name") return String(a.dataset.name || "").localeCompare(String(b.dataset.name || ""));
      const left = Number(a.dataset.total || "-1");
      const right = Number(b.dataset.total || "-1");
      return right - left || String(a.dataset.name || "").localeCompare(String(b.dataset.name || ""));
    });
    for (const row of visible) list.appendChild(row);
  }, [query, party, chamber, sort]);

  return (
    <div className="org-filters">
      <label>
        Filter by name
        <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" />
      </label>
      {partyOptions.length ? (
        <label>
          Party
          <select value={party} onChange={(event) => setParty(event.target.value)}>
            <option value="">All listed parties</option>
            {partyOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      ) : null}
      {chamberOptions.length ? (
        <label>
          Chamber
          <select value={chamber} onChange={(event) => setChamber(event.target.value)}>
            <option value="">All listed chambers</option>
            {chamberOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      ) : null}
      <label>
        Sort
        <select value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="amount">Filed amount</option>
          <option value="name">Name</option>
        </select>
      </label>
    </div>
  );
}
