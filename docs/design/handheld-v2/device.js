(function () {
  function main(DATA) {
    if (!DATA) return;

  const SEEN_KEY = "politidex-mockup-seen-v1";
  const TABS = [
    { id: "record", label: "Record" },
    { id: "path", label: "Path" },
    { id: "posts", label: "Posts" },
    { id: "bills", label: "Bills" },
    { id: "givers", label: "Givers" },
    { id: "note", label: "Note" }
  ];
  const SEGMENTS = 12;
  const COMMITTEE_COLORS = {
    "Appropriations": { bg: "#5a4a18", fg: "#f3e7b8" },
    "Ways and Means": { bg: "#4a3218", fg: "#f0d3a8" },
    "Finance": { bg: "#3d3a16", fg: "#e6e3a8" },
    "Budget": { bg: "#4a3d12", fg: "#e8d48a" },
    "Financial Services": { bg: "#0e4a48", fg: "#b8f0e8" },
    "Energy and Commerce": { bg: "#5a3510", fg: "#f5d0a0" },
    "Energy and Natural Resources": { bg: "#2a4518", fg: "#d4efb0" },
    "Environment and Public Works": { bg: "#143c28", fg: "#b8edc8" },
    "Agriculture, Nutrition, and Forestry": { bg: "#1f4a1a", fg: "#c8efb0" },
    "Armed Services": { bg: "#2c3840", fg: "#c8d4dc" },
    "Homeland Security": { bg: "#2a3048", fg: "#c8cee8" },
    "Intelligence": { bg: "#3a2450", fg: "#e0c8f0" },
    "Judiciary": { bg: "#4a2450", fg: "#ecc8f0" },
    "Rules and Administration": { bg: "#3a3428", fg: "#e0d8c8" },
    "House Administration": { bg: "#343430", fg: "#d8d8d0" },
    "Printing": { bg: "#3a3a32", fg: "#e0e0d0" },
    "Veterans' Affairs": { bg: "#5a2e22", fg: "#f0c8b8" },
    "Foreign Affairs": { bg: "#0e3c48", fg: "#b0e4f0" },
    "Strategic Competition Between the United States and the Chinese Communist Party": { bg: "#1c3040", fg: "#b8cce0" },
    "Education and Workforce": { bg: "#4a4410", fg: "#efe8a8" },
    "Health, Education, Labor, and Pensions": { bg: "#14503a", fg: "#b8f0d4" },
    "Commerce, Science, and Transportation": { bg: "#0e4048", fg: "#b0e8f0" },
    "Science, Space, and Technology": { bg: "#16324a", fg: "#b8d4f0" },
    "Small Business and Entrepreneurship": { bg: "#5a3a18", fg: "#f0d0a0" },
    "Oversight and Government Reform": { bg: "#3a2c48", fg: "#d8cce8" },
    "Indian Affairs": { bg: "#4a2c14", fg: "#efd0b0" }
  };
  const FALLBACK = [
    { bg: "#1f4a52", fg: "#c8eef0" },
    { bg: "#4a3a1f", fg: "#f0e4c8" },
    { bg: "#3a1f4a", fg: "#e8c8f0" },
    { bg: "#1f4a32", fg: "#c8f0dc" },
    { bg: "#4a2f1f", fg: "#f0d4c8" },
    { bg: "#1f2f4a", fg: "#c8d4f0" },
    { bg: "#4a4a1f", fg: "#f0f0c8" },
    { bg: "#2f1f3a", fg: "#e0c8e8" }
  ];

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function committeeKey(name) {
    return String(name || "").replace(/^\s+|\s+$/g, "");
  }

  function committeeColor(name) {
    const key = committeeKey(name);
    if (COMMITTEE_COLORS[key]) return COMMITTEE_COLORS[key];
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return FALLBACK[h % FALLBACK.length];
  }

  function maxima() {
    if (DATA.stat_maxima) {
      const s = DATA.stat_maxima;
      return {
        terms: Number(s.terms) || 0,
        bills: Number(s.bills) || 0,
        committees: Number(s.committees) || 0,
        receipts: Number(s.receipts) || 0,
        pac: Number(s.pac) || 0,
        cosponsored: Number(s.cosponsored) || 0
      };
    }
    const m = { terms: 0, bills: 0, committees: 0, receipts: 0, pac: 0, cosponsored: 0 };
    for (const x of DATA.members) {
      m.terms = Math.max(m.terms, Number(x.terms_count) || 0);
      m.bills = Math.max(m.bills, Number(x.sponsored_bill_count) || 0);
      m.committees = Math.max(m.committees, (x.committees || []).length);
      m.receipts = Math.max(m.receipts, Number(x.receipts) || 0);
      m.pac = Math.max(m.pac, Number(x.pac_total) || 0);
      m.cosponsored = Math.max(m.cosponsored, Number(x.cosponsored_count) || 0);
    }
    return m;
  }

  function segments(value, max) {
    const v = Number(value) || 0;
    if (v <= 0 || max <= 0) return 0;
    return Math.max(1, Math.min(SEGMENTS, Math.round((v / max) * SEGMENTS)));
  }

  function validSeen(list) {
    const allowed = new Set(DATA.members.map((m) => m.slug));
    return (Array.isArray(list) ? list : []).filter((s) => typeof s === "string" && allowed.has(s));
  }

  function readSeen() {
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      return validSeen(raw ? JSON.parse(raw) : []);
    } catch {
      return [];
    }
  }

  function markSeen(slug) {
    const next = Array.from(new Set(readSeen().concat(slug)));
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch (_) {}
    return validSeen(next);
  }

  function seenMeter() {
    const n = readSeen().length;
    const total = DATA.members.length;
    return `<div class="seen-meter" aria-live="polite" title="Viewed on this device only. Not a score or ranking.">Seen ${n}/${total}<span class="hint">This device only · not a score</span></div>`;
  }

  function monogram(name) {
    return name.split(/\s+/).filter(Boolean).slice(-2).map((p) => p[0]).join("").toUpperCase();
  }

  function backdropFor(m) {
    const first = (m.committees && m.committees[0] && m.committees[0].short) || m.bioguide || "x";
    return committeeColor(first).bg;
  }

  function portrait(m, withScan) {
    const bg = backdropFor(m);
    const scan = withScan ? `<div class="scan-beam" aria-hidden="true"></div>` : "";
    if (m.photo) {
      return `<div class="plate"><div class="plate-bg" style="background:${bg}"></div><img src="${m.photo}" alt="Official portrait of ${escapeHtml(m.name)}" width="280" height="350">${scan}</div>`;
    }
    return `<div class="plate"><div class="plate-bg" style="background:${bg}"></div><div class="plate-ph">${escapeHtml(monogram(m.name))}</div>${scan}</div>`;
  }

  function badges(m) {
    if (!m.committees || !m.committees.length) {
      return `<span class="na">Committee assignments not available</span>`;
    }
    return `<div class="badges">${m.committees.map((c) => {
      const short = committeeKey(c.short);
      const col = committeeColor(short);
      const title = committeeKey(c.name) + (c.role && c.role !== "Member" ? " · " + c.role : "");
      return `<span class="badge" style="background:${col.bg};color:${col.fg}" title="${escapeHtml(title)}">${escapeHtml(short)}</span>`;
    }).join("")}</div>`;
  }

  function fmtDay(iso) {
    if (!iso) return null;
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return iso;
    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return months[+m[2] - 1] + " " + (+m[3]) + ", " + m[1];
  }

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  function fmtCount(n) {
    if (n == null || n === "") return null;
    return Number(n).toLocaleString("en-US");
  }

  function grille() {
    return `<span class="grille" aria-hidden="true">${"<i></i>".repeat(8)}</span>`;
  }

  function shellTop() {
    const e = DATA.contacts.editor;
    const c = DATA.contacts.corrections;
    return `
      <a class="skip" href="#main">Skip to content</a>
      <div class="banner"><strong>Visual mockup only.</strong> This is not the live Politidex site and has not been deployed. The live people index remains off pending legal and privacy review. Every figure is taken from an official public record. <a href="README.md">About this reference</a></div>
      <div class="stage">
      <div class="device">
        <div class="device-top">
          <div class="leds" aria-hidden="true"><span class="led led-power"></span><span class="led led-sync"></span></div>
          <a class="brand" href="index.html">Politidex<span>Record reader · mockup v2</span></a>
          ${seenMeter()}
        </div>`;
  }

  function shellBottom(contacts) {
    const e = DATA.contacts.editor;
    const c = DATA.contacts.corrections;
    return `
        <div class="device-foot">
          ${grille()}
          <span>Editorial: <a href="mailto:${e}">${e}</a> · Corrections: <a href="mailto:${c}">${c}</a></span>
        </div>
      </div>
      </div>`;
  }

  function dpad(opts) {
    const a = opts.a || {};
    const b = opts.b || {};
    const aBtn = a.disabled
      ? `<button type="button" class="ab-btn ab-a" disabled title="${escapeHtml(a.title || "")}"><span>A</span>${escapeHtml(a.label || "A")}</button>`
      : `<button type="button" class="ab-btn ab-a" data-act="${escapeHtml(a.act || "open")}"><span>A</span>${escapeHtml(a.label || "Open")}</button>`;
    const bBtn = b.href
      ? `<a class="ab-btn ab-b" href="${escapeHtml(b.href)}"><span>B</span>${escapeHtml(b.label || "Back")}</a>`
      : `<button type="button" class="ab-btn ab-b" data-act="${escapeHtml(b.act || "back")}"><span>B</span>${escapeHtml(b.label || "Back")}</button>`;
    return `
      <div class="dpad">
        <button type="button" class="dpad-btn dpad-up" data-act="tab-prev" aria-label="${opts.upLabel || "Up"}">▲</button>
        <button type="button" class="dpad-btn dpad-left" data-act="prev" aria-label="Previous">◀</button>
        <button type="button" class="dpad-btn dpad-right" data-act="next" aria-label="Next">▶</button>
        <button type="button" class="dpad-btn dpad-down" data-act="tab-next" aria-label="${opts.downLabel || "Down"}">▼</button>
        <span class="dpad-center" aria-hidden="true"></span>
      </div>
      <div class="ab">${bBtn}${aBtn}</div>
      <p class="control-hint">${opts.hint}</p>`;
  }

  function cite(sourceName, url, asOf) {
    const src = url
      ? `<a class="cite" href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(sourceName)}</a>`
      : `<span class="cite">${escapeHtml(sourceName)}</span>`;
    const when = asOf ? `<span class="as-of"> As of ${escapeHtml(asOf)}.</span>` : `<span class="as-of"> As-of date not stored in this working copy.</span>`;
    return `${src}${when}`;
  }

  function typingTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || el.isContentEditable;
  }

  function bindActs(map) {
    document.querySelectorAll("[data-act]").forEach((el) => {
      if (el.tagName === "A") return;
      el.addEventListener("click", () => {
        const fn = map[el.dataset.act];
        if (fn) fn();
      });
    });
  }

  /* ---------- Index ---------- */
  function renderIndex() {
    document.title = "Field guide index · Politidex mockup v2";
    const members = DATA.members;
    const seen = new Set(readSeen());
    const states = [...new Map(members.map((m) => [m.state, m.state_name || m.state])).entries()]
      .sort((a, b) => a[1].localeCompare(b[1]));
    const committees = [...new Set(members.flatMap((m) => (m.committees || []).map((c) => committeeKey(c.short))))].sort();

    const controls = dpad({
      upLabel: "Move up",
      downLabel: "Move down",
      a: { act: "open", label: "Open" },
      b: { href: "README.md", label: "About" },
      hint: "Arrows move the cursor. A or Enter opens an entry. B returns to versions."
    });

    document.body.innerHTML = `
      ${shellTop()}
        <div class="screens-index">
          <div class="rail" role="group" aria-label="Device controls">${controls}</div>
          <div class="lcd lcd-index" id="main">
            <p class="kicker">Catalog · ${members.length} current members</p>
            <h1 class="page-title">Public record catalog</h1>
            <p class="lede">Each card is one current member of Congress. Type pills are current full-committee assignments, each with its own color — not party colors, and not scores. Arrow keys move the cursor; A or Enter opens an entry.</p>
            <details class="note">
              <summary>About this mockup’s sources</summary>
              <p>${escapeHtml(DATA.note)}</p>
            </details>
            <form class="filters" id="filters">
              <div class="filter-group">
                <label>Party</label>
                <div class="chips">
                  <button type="button" class="chip" data-filter="party" data-value="" aria-pressed="true">All</button>
                  <button type="button" class="chip" data-filter="party" data-value="D" aria-pressed="false">Democratic</button>
                  <button type="button" class="chip" data-filter="party" data-value="R" aria-pressed="false">Republican</button>
                </div>
              </div>
              <div class="filter-group">
                <label>Chamber</label>
                <div class="chips">
                  <button type="button" class="chip" data-filter="chamber" data-value="" aria-pressed="true">All</button>
                  <button type="button" class="chip" data-filter="chamber" data-value="senate" aria-pressed="false">Senate</button>
                  <button type="button" class="chip" data-filter="chamber" data-value="house" aria-pressed="false">House</button>
                </div>
              </div>
              <div class="filter-group">
                <label for="state-filter">State</label>
                <select id="state-filter">
                  <option value="">All states</option>
                  ${states.map(([code, name]) => `<option value="${escapeHtml(code)}">${escapeHtml(name)}</option>`).join("")}
                </select>
              </div>
              <div class="filter-group">
                <label for="committee-filter">Committee</label>
                <select id="committee-filter">
                  <option value="">All committees</option>
                  ${committees.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
                </select>
              </div>
              <p class="result-count" id="count"></p>
            </form>
            <div class="grid" id="grid"></div>
          </div>
        </div>
        <div class="controls-bottom" role="group" aria-label="Device controls">${controls}</div>
      ${shellBottom()}`;

    const state = { party: "", chamber: "", state: "", committee: "" };
    let cursor = 0;
    let shown = members;

    function card(m) {
      const mark = seen.has(m.slug) ? `<span class="card-seen">Seen</span>` : "";
      return `<a class="card" data-slug="${escapeHtml(m.slug)}" href="entry.html?id=${encodeURIComponent(m.slug)}">
        <div class="card-top"><span class="num">No. ${escapeHtml(m.number_label)}</span>${mark}<span class="party-mark">${escapeHtml(m.party_abbr)}</span></div>
        ${portrait(m, false)}
        <div class="card-body">
          <h2>${escapeHtml(m.name)}</h2>
          <p class="meta">${escapeHtml(m.category)} · ${escapeHtml(m.region)} · ${escapeHtml(m.party)}</p>
          ${badges(m)}
        </div>
      </a>`;
    }

    function columnCount() {
      const grid = document.getElementById("grid");
      if (!grid) return 1;
      const style = getComputedStyle(grid).gridTemplateColumns;
      return style ? style.split(" ").length : 1;
    }

    function paintCursor(scroll) {
      const cards = [...document.querySelectorAll("#grid .card")];
      cards.forEach((el, i) => el.classList.toggle("is-cursor", i === cursor));
      if (scroll && cards[cursor]) cards[cursor].scrollIntoView({ block: "nearest" });
    }

    function openCursor() {
      const cardEl = document.querySelectorAll("#grid .card")[cursor];
      if (cardEl) location.href = cardEl.getAttribute("href");
    }

    function apply() {
      shown = members.filter((m) => {
        if (state.party && m.party_abbr !== state.party) return false;
        if (state.chamber && m.chamber !== state.chamber) return false;
        if (state.state && m.state !== state.state) return false;
        if (state.committee && !(m.committees || []).some((c) => committeeKey(c.short) === state.committee)) return false;
        return true;
      });
      document.getElementById("grid").innerHTML = shown.map(card).join("") ||
        `<p class="note">No members in this mockup set match those filters.</p>`;
      document.getElementById("count").textContent = `Showing ${shown.length} of ${members.length} entries`;
      cursor = Math.min(cursor, Math.max(0, shown.length - 1));
      paintCursor(false);
    }

    document.querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.filter;
        state[key] = btn.dataset.value;
        btn.parentElement.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        cursor = 0;
        apply();
      });
    });
    document.getElementById("state-filter").addEventListener("change", (e) => { state.state = e.target.value; cursor = 0; apply(); });
    document.getElementById("committee-filter").addEventListener("change", (e) => { state.committee = e.target.value; cursor = 0; apply(); });

    const move = {
      prev: () => { cursor = Math.max(0, cursor - 1); paintCursor(true); },
      next: () => { cursor = Math.min(shown.length - 1, cursor + 1); paintCursor(true); },
      "tab-prev": () => { cursor = Math.max(0, cursor - columnCount()); paintCursor(true); },
      "tab-next": () => { cursor = Math.min(shown.length - 1, cursor + columnCount()); paintCursor(true); },
      open: openCursor,
      back: () => { location.href = "README.md"; }
    };
    bindActs(move);

    document.addEventListener("keydown", (ev) => {
      if (typingTarget(ev.target)) return;
      if (!shown.length) return;
      const cols = columnCount();
      if (ev.key === "ArrowRight") { ev.preventDefault(); move.next(); }
      else if (ev.key === "ArrowLeft") { ev.preventDefault(); move.prev(); }
      else if (ev.key === "ArrowDown") { ev.preventDefault(); move["tab-next"](); }
      else if (ev.key === "ArrowUp") { ev.preventDefault(); move["tab-prev"](); }
      else if (ev.key === "Enter" || ev.key.toLowerCase() === "a") { ev.preventDefault(); openCursor(); }
      else if (ev.key === "Escape" || ev.key.toLowerCase() === "b") { ev.preventDefault(); move.back(); }
    });

    apply();
  }

  /* ---------- Entry ---------- */
  function bySlug(slug) {
    return DATA.members.find((m) => m.slug === slug);
  }

  function asOf(obj) {
    return obj && obj.display ? obj.display : null;
  }

  function renderEntry() {
    const params = new URLSearchParams(location.search);
    const slug = params.get("id") || DATA.featured_slug;
    const members = DATA.members;
    const m = bySlug(slug) || bySlug(DATA.featured_slug) || members[0];
    const idx = members.indexOf(m);
    const prev = members[(idx - 1 + members.length) % members.length];
    const next = members[(idx + 1) % members.length];
    markSeen(m.slug);
    const max = maxima();

    document.title = `No. ${m.number_label} ${m.name} · Politidex mockup v2`;

    const src = m.sources || {};
    const careerAsOf = asOf(src.career_retrieved);
    const memberAsOf = asOf(src.member_retrieved);
    const fecAsOf = asOf(src.fec_bulk_retrieved);
    const cov = m.fec_coverage_end && m.fec_coverage_end.display ? m.fec_coverage_end.display : null;
    const sponsoredAsOf = asOf(src.sponsored_retrieved) || careerAsOf;

    const facts = [
      {
        label: "Terms in Congress",
        value: m.terms_count != null ? `${fmtCount(m.terms_count)} terms` : null,
        raw: m.terms_count,
        max: max.terms,
        sourceName: "Congress.gov (career compilation)",
        url: src.congress_member_url,
        asOf: careerAsOf,
        note: m.first_year ? `First year recorded in this compilation: ${m.first_year}. Each Congress is counted as one term.` : ""
      },
      {
        label: "Bills and resolutions sponsored",
        value: m.sponsored_bill_count != null ? fmtCount(m.sponsored_bill_count) : null,
        raw: m.sponsored_bill_count,
        max: max.bills,
        sourceName: "Congress.gov",
        url: src.congress_member_url,
        asOf: careerAsOf,
        note: "Amendments are not included."
      },
      {
        label: "Current full-committee assignments",
        value: m.committees && m.committees.length ? String(m.committees.length) : null,
        raw: (m.committees || []).length,
        max: max.committees,
        sourceName: m.chamber === "house" ? "Office of the Clerk, U.S. House (MemberData.xml)" : "U.S. Senate committee roster XML",
        url: m.chamber === "house" ? "https://clerk.house.gov/xml/lists/MemberData.xml" : "https://www.senate.gov/committees/membership.htm",
        asOf: m.chamber === "house" ? "Nov 3, 2026 (House Clerk publish date)" : null,
        note: "Subcommittees are omitted, as in the production build."
      },
      {
        label: "Total receipts, 2025–26 cycle",
        value: m.receipts_display,
        raw: m.receipts,
        max: max.receipts,
        sourceName: "Federal Election Commission, all-candidates summary (weball)",
        url: src.fec_candidate_url,
        asOf: cov ? `coverage through ${cov}` : fecAsOf,
        note: "Official candidate summary. When more than one candidate ID exists, the row with the larger receipts is shown."
      },
      {
        label: "Contributions from other political committees, 2025–26 cycle",
        value: m.pac_total_display,
        raw: m.pac_total,
        max: max.pac,
        sourceName: "Federal Election Commission, all-candidates summary (weball)",
        url: src.fec_candidate_url,
        asOf: cov ? `coverage through ${cov}` : fecAsOf,
        note: "This is the official aggregate, not a sum of the five committees listed under Givers."
      },
      {
        label: "Cosponsored bills and resolutions (Congress.gov count)",
        value: m.cosponsored_count != null ? fmtCount(m.cosponsored_count) : null,
        raw: m.cosponsored_count,
        max: max.cosponsored,
        sourceName: "Congress.gov member record",
        url: src.congress_member_url,
        asOf: memberAsOf,
        note: "This is the count published on the member record; it is not limited to the 119th Congress."
      }
    ];

    function factRow(f) {
      if (f.value == null) {
        return `<div class="fact"><div class="fact-label">${escapeHtml(f.label)}</div><div class="fact-value na">Not available</div>${cite(f.sourceName, f.url, f.asOf)}</div>`;
      }
      const on = segments(f.raw, f.max);
      const segs = Array.from({ length: SEGMENTS }, (_, i) => `<i class="${i < on ? "on" : ""}"></i>`).join("");
      return `<div class="fact">
        <div class="fact-label">${escapeHtml(f.label)}</div>
        <div class="fact-value">${escapeHtml(f.value)}</div>
        <div class="segbar" aria-hidden="true">${segs}</div>
        <div class="cite">${cite(f.sourceName, f.url, f.asOf)} ${f.note ? escapeHtml(f.note) : ""}</div>
      </div>`;
    }

    const stages = (m.stages || []).map((s, i) => {
      const chamber = String(s.chamber).includes("Senate") ? "U.S. Senate" : "U.S. House";
      const place = s.district != null ? `${s.state}-${s.district}` : s.state;
      const end = s.end_year == null ? "present" : s.end_year;
      const arrow = i < m.stages.length - 1 ? `<div class="arrow" aria-hidden="true">→</div>` : "";
      return `<div class="stage"><strong>${escapeHtml(chamber)}</strong><div class="when">${escapeHtml(place)} · ${s.start_year}–${end}</div></div>${arrow}`;
    }).join("");

    const posts = [];
    (m.leadership || []).forEach((r) => {
      const start = r.start ? fmtDay(r.start) || r.start : null;
      posts.push(`<li><strong>${escapeHtml(r.title)}</strong><div class="role">Current chamber leadership title from unitedstates/congress-legislators${start ? `, starting ${escapeHtml(start)}` : ""}. Retrieval date is not stored in this working copy.</div></li>`);
    });
    (m.committees_full || m.committees || []).forEach((c) => {
      const role = c.role && c.role !== "Member" ? c.role : "Member";
      const when = c.as_of_label ? `As of ${escapeHtml(c.as_of_label)}.` : "";
      posts.push(`<li><strong>${escapeHtml(role)}, ${escapeHtml(committeeKey(c.name))}</strong><div class="role">${escapeHtml(c.source_name || "")}${when ? " " + when : ""} ${c.source_url ? `<a href="${escapeHtml(c.source_url)}" rel="noopener noreferrer">Source</a>` : ""}</div></li>`);
    });

    const bills = (m.bills_119 || []).map((b) => {
      const title = b.title || "Title not available in this working copy";
      const id = b.url
        ? `<a class="bill-id" href="${escapeHtml(b.url)}" rel="noopener noreferrer">${escapeHtml(b.label)}</a>`
        : `<span class="bill-id">${escapeHtml(b.label)}</span>`;
      return `<li>${id}<span>${escapeHtml(title)}</span>${b.introduced ? `<div class="bill-date">Introduced ${escapeHtml(fmtDay(b.introduced) || b.introduced)}</div>` : ""}${b.policy_area ? `<div class="bill-date">Congress.gov policy area: ${escapeHtml(b.policy_area)}</div>` : ""}</li>`;
    }).join("") || `<p class="na">No 119th-Congress sponsored items were listed in the sponsored-legislation file.</p>`;

    const maxPac = Math.max(0, ...(m.pacs || []).map((p) => p.amount || 0));
    const pacs = (m.pacs || []).map((p) => {
      const w = maxPac ? Math.max(4, (p.amount / maxPac) * 100) : 0;
      const org = p.org_label
        ? `FEC interest group category: ${escapeHtml(p.org_label)}`
        : "FEC interest group category: not listed on this committee record";
      const conn = p.connected_org ? ` · Connected organization: ${escapeHtml(p.connected_org)}` : "";
      return `<div class="pac">
        <div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap">
          <div class="name"><a href="${escapeHtml(p.fec_committee_url)}" rel="noopener noreferrer">${escapeHtml(p.name)}</a></div>
          <div class="amt">${escapeHtml(p.amount_display)}</div>
        </div>
        <div class="pac-bar" aria-hidden="true"><i style="width:${w.toFixed(1)}%"></i></div>
        <div class="cite">${org}${conn}. <a href="${escapeHtml(p.fec_committee_url)}" rel="noopener noreferrer">FEC committee record</a>.</div>
      </div>`;
    }).join("") || `<p class="na">Top committee givers were not available from the pas2 file in this working copy.</p>`;

    const photoCap = m.photo_attribution
      ? `Official depiction. ${m.photo_attribution}.`
      : "Official portrait not available in the Congress.gov member record used for this mockup.";

    const tabBtns = TABS.map((t, i) =>
      `<li role="presentation"><button type="button" role="tab" id="tab-${t.id}" aria-controls="panel-${t.id}" aria-selected="${i === 0 ? "true" : "false"}" tabindex="${i === 0 ? "0" : "-1"}">${escapeHtml(t.label)}</button></li>`
    ).join("");

    const controls = dpad({
      upLabel: "Previous tab",
      downLabel: "Next tab",
      a: { disabled: true, label: "Compare", title: "Compare is planned for Phase 2" },
      b: { href: "index.html", label: "Back" },
      hint: "Left/right change entry. Up/down change tab. B or Escape returns to the index. A (Compare) is reserved for Phase 2."
    });

    document.body.innerHTML = `
      ${shellTop()}
        <div class="screens-entry is-booting" id="entry-screens">
          <section class="lcd lcd-portrait">
            <div class="lcd-body">
              ${portrait(m, true)}
              <div class="entry-copy-id">
                <p class="caption">${escapeHtml(photoCap)} Bioguide ID ${escapeHtml(m.bioguide)}.</p>
                <p class="boot-status" id="boot-status">Scanning record…</p>
                <div class="entry-id"><span class="num">No. ${escapeHtml(m.number_label)}</span><span class="party-mark">${escapeHtml(m.party_abbr)}</span></div>
                <h1 class="page-title">${escapeHtml(m.name)}</h1>
                <p class="species">${escapeHtml(m.category)} · ${escapeHtml(m.region)}</p>
                <p class="meta">${escapeHtml(m.party)}</p>
                ${badges(m)}
              </div>
            </div>
          </section>
          <section class="lcd lcd-data">
            <ul class="tablist" role="tablist" aria-label="Entry sections">${tabBtns}</ul>
            <div class="tab-panel" role="tabpanel" id="panel-record" aria-labelledby="tab-record">
              <h2>Recorded figures</h2>
              <p class="hint">Raw counts and dollar amounts, not scores, ratings, or “base stats.”</p>
              <p class="bar-note">Bar length: relative to the largest value among the 24 members in this mockup. Not a score or rank.</p>
              <div class="facts">${facts.map(factRow).join("")}</div>
            </div>
            <div class="tab-panel" role="tabpanel" id="panel-path" aria-labelledby="tab-path" hidden>
              <h2>Career path</h2>
              <p class="hint">Congressional terms only, collapsed by chamber and district. State or local offices before Congress are not in the current build. Congress.gov records a special-election or appointed start as that Congress’s start year.</p>
              <div class="chain">${stages || `<p class="na">Career stages not available.</p>`}</div>
              <p class="cite" style="margin-top:.7rem">${cite("Congress.gov", src.congress_member_url, careerAsOf)}</p>
            </div>
            <div class="tab-panel" role="tabpanel" id="panel-posts" aria-labelledby="tab-posts" hidden>
              <h2>Posts</h2>
              <p class="hint">Current chamber leadership titles and current full-committee roles. These are offices held, not abilities or scores. Senate committee roster copies in this working copy do not store a retrieval date.</p>
              <ul class="posts">${posts.join("") || `<li class="na">No current posts were listed in the source files used for this mockup.</li>`}</ul>
            </div>
            <div class="tab-panel" role="tabpanel" id="panel-bills" aria-labelledby="tab-bills" hidden>
              <h2>Recently listed sponsored bills, 119th Congress</h2>
              <p class="hint">Up to eight items, in the order they appear on the Congress.gov sponsored-legislation list (most recent first). Official titles only.</p>
              <ul class="bills">${bills}</ul>
              <p class="cite">${cite("Congress.gov sponsored legislation", src.congress_member_url, sponsoredAsOf)}</p>
            </div>
            <div class="tab-panel" role="tabpanel" id="panel-givers" aria-labelledby="tab-givers" hidden>
              <h2>Top political-committee givers, 2025–26 cycle</h2>
              <p class="hint">Committee-level givers only. Individual donors are not shown. The official aggregate from other political committees is in Record. This list is the five largest net type-24K totals in the 2025–26 FEC pas2 file (memo rows excluded) and may not match that aggregate. Bar length is relative only to these five committees, not a rating. Detailed commercial “industry” codes are not in the current build; the label here is the FEC interest group category and connected organization, when listed. ${escapeHtml(DATA.disclaimer)}</p>
              <div class="pacs">${pacs}</div>
              <p class="cite">${cite("Federal Election Commission pas2 and committee master", src.fec_candidate_url, fecAsOf)}</p>
            </div>
            <div class="tab-panel" role="tabpanel" id="panel-note" aria-labelledby="tab-note" hidden>
              <h2>From the official record</h2>
              <p class="flavor">${escapeHtml(m.flavor)}</p>
              <p class="hint">This sentence is a restatement of official congressional terms. It is not an official biographical sketch; narrative bio text is not stored in the current build.</p>
              <p class="cite">${cite("Congress.gov", src.congress_member_url, careerAsOf)}</p>
            </div>
          </section>
        </div>
        <div class="controls-bottom" role="group" aria-label="Device controls">${controls}</div>
        <nav class="pager" aria-label="Adjacent entries">
          <a href="entry.html?id=${encodeURIComponent(prev.slug)}"><div class="dir">← Previous</div><strong>No. ${escapeHtml(prev.number_label)} · ${escapeHtml(prev.name)}</strong></a>
          <a href="entry.html?id=${encodeURIComponent(next.slug)}" style="text-align:right"><div class="dir">Next →</div><strong>No. ${escapeHtml(next.number_label)} · ${escapeHtml(next.name)}</strong></a>
        </nav>
      ${shellBottom()}`;

    let tabIndex = 0;
    const screen = document.getElementById("entry-screens");
    const status = document.getElementById("boot-status");

    function setTab(i) {
      tabIndex = (i + TABS.length) % TABS.length;
      TABS.forEach((t, n) => {
        const btn = document.getElementById("tab-" + t.id);
        const panel = document.getElementById("panel-" + t.id);
        const on = n === tabIndex;
        btn.setAttribute("aria-selected", on ? "true" : "false");
        btn.tabIndex = on ? 0 : -1;
        panel.hidden = !on;
      });
    }

    TABS.forEach((t, n) => {
      document.getElementById("tab-" + t.id).addEventListener("click", () => setTab(n));
    });

    const routes = {
      prev: () => { location.href = "entry.html?id=" + encodeURIComponent(prev.slug); },
      next: () => { location.href = "entry.html?id=" + encodeURIComponent(next.slug); },
      "tab-prev": () => setTab(tabIndex - 1),
      "tab-next": () => setTab(tabIndex + 1),
      back: () => { location.href = "index.html"; }
    };
    bindActs(routes);

    document.addEventListener("keydown", (ev) => {
      if (typingTarget(ev.target)) return;
      if (ev.key === "ArrowLeft") { ev.preventDefault(); routes.prev(); }
      else if (ev.key === "ArrowRight") { ev.preventDefault(); routes.next(); }
      else if (ev.key === "ArrowUp") { ev.preventDefault(); routes["tab-prev"](); }
      else if (ev.key === "ArrowDown") { ev.preventDefault(); routes["tab-next"](); }
      else if (ev.key === "Escape" || ev.key === "Backspace" || ev.key.toLowerCase() === "b") {
        ev.preventDefault();
        routes.back();
      }
    });

    function finishBoot() {
      screen.classList.remove("is-booting");
      screen.classList.add("is-ready");
      status.textContent = "Entry loaded";
      status.classList.add("is-ready");
    }

    if (prefersReducedMotion()) finishBoot();
    else window.setTimeout(finishBoot, 750);
  }

  const page = document.body.dataset.page;
  if (page === "index") renderIndex();
  else if (page === "entry") renderEntry();
  }

  if (window.POLITIDEX_MOCKUP) {
    main(window.POLITIDEX_MOCKUP);
  } else {
    fetch("sample-data.json")
      .then(function (res) {
        if (!res.ok) throw new Error("sample-data.json could not be loaded");
        return res.json();
      })
      .then(function (data) {
        window.POLITIDEX_MOCKUP = data;
        main(data);
      })
      .catch(function () {
        document.body.insertAdjacentHTML(
          "afterbegin",
          "<p class=\"banner\">Could not load sample-data.json. Serve this folder over HTTP.</p>"
        );
      });
  }
})();
