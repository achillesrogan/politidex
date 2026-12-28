"use client";

import { useEffect } from "react";
import { classifySearchInput } from "@/lib/geo-lookup.mjs";

const seenStorage = "politidex.seen";

function tabButtons() {
  return [...document.querySelectorAll<HTMLButtonElement>('.lcd-data .tablist [role="tab"]')];
}

function readSeen(allowed: Set<string>) {
  try {
    const raw = localStorage.getItem(seenStorage);
    const list = raw ? JSON.parse(raw) : [];
    return (Array.isArray(list) ? list : []).filter((slug) => typeof slug === "string" && allowed.has(slug));
  } catch {
    return [];
  }
}

function writeSeen(slugs: string[]) {
  try { localStorage.setItem(seenStorage, JSON.stringify(slugs)); } catch { /* private mode */ }
}

export default function HandheldBehavior({
  mode,
  slug,
  total,
  slugs,
  prevHref,
  nextHref,
}: {
  mode: "index" | "entry";
  slug?: string;
  total: number;
  slugs: string[];
  prevHref?: string;
  nextHref?: string;
}) {
  useEffect(() => {
    const allowed = new Set(slugs);
    const paint = (count: number) => {
      const node = document.getElementById("seen-meter");
      if (!node) return;
      node.textContent = "";
      const line = document.createElement("span");
      line.textContent = "Seen " + count;
      const hint = document.createElement("span");
      hint.className = "hint";
      hint.textContent = "This device only, not a score";
      node.append(line, hint);
    };
    let seen = readSeen(allowed);
    if (mode === "entry" && slug && allowed.has(slug) && !seen.includes(slug)) {
      seen = seen.concat(slug);
      writeSeen(seen);
    }
    paint(seen.length);
    document.querySelectorAll<HTMLElement>("[data-slug]").forEach((card) => {
      const mark = card.querySelector<HTMLElement>(".card-seen");
      if (!mark) return;
      mark.hidden = !seen.includes(card.dataset.slug || "");
    });

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const screens = document.getElementById("entry-screens");
    const status = document.getElementById("boot-status");
    let bootTimer = 0;
    const finish = () => {
      screens?.classList.remove("is-booting");
      screens?.classList.add("is-ready");
      if (status) status.textContent = "Entry loaded";
    };
    if (reduced) finish();
    else bootTimer = window.setTimeout(finish, 750);

    let tab = 0;
    const setTab = (index: number, moveFocus = false) => {
      const buttons = tabButtons();
      if (!buttons.length) return;
      tab = (index + buttons.length) % buttons.length;
      buttons.forEach((button, n) => {
        const panelId = button.getAttribute("aria-controls") || "";
        const panel = panelId ? document.getElementById(panelId) : null;
        const on = n === tab;
        button.setAttribute("aria-selected", on ? "true" : "false");
        button.tabIndex = on ? 0 : -1;
        if (panel) panel.hidden = !on;
        if (on && moveFocus) button.focus();
      });
    };

    const cards = () => [...document.querySelectorAll<HTMLElement>("#grid .card:not([hidden])")];

    const onKey = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || el?.isContentEditable) return;
      if (!el?.closest(".tablist")) return;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") { event.preventDefault(); setTab(tab + 1, true); }
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") { event.preventDefault(); setTab(tab - 1, true); }
      else if (event.key === "Home") { event.preventDefault(); setTab(0, true); }
      else if (event.key === "End") { event.preventDefault(); setTab(tabButtons().length - 1, true); }
    };
    const onTabClick = (event: Event) => {
      const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('.lcd-data .tablist [role="tab"]');
      if (!button) return;
      const index = tabButtons().indexOf(button);
      if (index >= 0) setTab(index);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onTabClick);

    const filters = { party: "", chamber: "", state: "", committee: "", name: "" };
    const applyFilters = () => {
      const needle = filters.name.trim().toLowerCase();
      document.querySelectorAll<HTMLElement>("#grid .card").forEach((card) => {
        const show = (!filters.party || card.dataset.party === filters.party)
          && (!filters.chamber || card.dataset.chamber === filters.chamber)
          && (!filters.state || card.dataset.state === filters.state)
          && (!filters.committee || (card.dataset.committees || "").split("|").includes(filters.committee))
          && (!needle || (card.dataset.name || "").toLowerCase().includes(needle));
        card.hidden = !show;
      });
      const visible = cards().length;
      const count = document.getElementById("result-count");
      if (count) count.textContent = "Showing " + visible + " of " + total + " entries";
      const active = [filters.party, filters.chamber, filters.state, filters.committee].filter(Boolean).length;
      const badge = document.getElementById("filter-count");
      if (badge) {
        badge.hidden = active === 0;
        badge.textContent = active ? String(active) : "";
      }
    };
    const onFilter = (event: Event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>(".chip");
      if (!button) return;
      const key = button.dataset.filter as keyof typeof filters | undefined;
      if (!key) return;
      filters[key] = button.dataset.value || "";
      button.parentElement?.querySelectorAll(".chip").forEach((chip) => {
        chip.setAttribute("aria-pressed", String(chip === button));
      });
      applyFilters();
    };
    const onSelect = (event: Event) => {
      const select = event.target as HTMLSelectElement;
      if (select.id === "state-filter") filters.state = select.value;
      if (select.id === "committee-filter") filters.committee = select.value === "all" ? "" : select.value;
      applyFilters();
    };
    const nameFilter = document.getElementById("name-filter") as HTMLInputElement | null;
    const filterMore = document.getElementById("filter-more") as HTMLDetailsElement | null;
    const syncFilterDisclosure = () => {
      if (!filterMore) return;
      if (window.matchMedia("(min-width: 561px)").matches) filterMore.open = true;
    };
    const onName = () => {
      const value = nameFilter?.value || "";
      const kind = classifySearchInput(value).kind;
      filters.name = kind === "zip" || kind === "address" ? "" : value;
      applyFilters();
    };
    document.getElementById("filters")?.addEventListener("click", onFilter);
    document.getElementById("state-filter")?.addEventListener("change", onSelect);
    document.getElementById("committee-filter")?.addEventListener("change", onSelect);
    nameFilter?.addEventListener("input", onName);
    window.addEventListener("resize", syncFilterDisclosure);
    if (mode === "index") {
      filters.name = nameFilter?.value || "";
      applyFilters();
      syncFilterDisclosure();
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    return () => {
      window.clearTimeout(bootTimer);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onTabClick);
      window.removeEventListener("resize", syncFilterDisclosure);
    };
  }, [mode, slug, total, slugs, prevHref, nextHref]);

  return null;
}
