"use client";

import { useEffect } from "react";

const seenStorage = "politidex.seen";
const TABS = ["record", "path", "posts", "bills", "givers", "note"];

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
      tab = (index + TABS.length) % TABS.length;
      TABS.forEach((id, n) => {
        const button = document.getElementById("tab-" + id);
        const panel = document.getElementById("panel-" + id);
        const on = n === tab;
        button?.setAttribute("aria-selected", on ? "true" : "false");
        if (button) button.tabIndex = on ? 0 : -1;
        if (panel) panel.hidden = !on;
        if (on && moveFocus) button?.focus();
      });
    };

    let cursor = 0;
    const cards = () => [...document.querySelectorAll<HTMLElement>("#grid .card:not([hidden])")];
    const paintCursor = (scroll: boolean) => {
      const list = cards();
      list.forEach((el, i) => el.classList.toggle("is-cursor", i === cursor));
      if (scroll && list[cursor]) list[cursor].scrollIntoView({ block: "nearest" });
    };
    const columns = () => {
      const grid = document.getElementById("grid");
      if (!grid) return 1;
      return getComputedStyle(grid).gridTemplateColumns.split(" ").length || 1;
    };

    const go = (href?: string) => { if (href) window.location.href = href; };
    const acts: Record<string, () => void> = {
      open: () => go(cards()[cursor]?.getAttribute("href") || undefined),
      prev: () => {
        if (mode === "entry") go(prevHref);
        else { cursor = Math.max(0, cursor - 1); paintCursor(true); }
      },
      next: () => {
        if (mode === "entry") go(nextHref);
        else { cursor = Math.min(cards().length - 1, cursor + 1); paintCursor(true); }
      },
      "tab-prev": () => {
        if (mode === "entry") setTab(tab - 1);
        else { cursor = Math.max(0, cursor - columns()); paintCursor(true); }
      },
      "tab-next": () => {
        if (mode === "entry") setTab(tab + 1);
        else { cursor = Math.min(cards().length - 1, cursor + columns()); paintCursor(true); }
      },
      back: () => { window.location.href = mode === "entry" ? "/people" : "/"; },
    };

    const onClick = (event: Event) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-act]");
      if (!target || target.tagName === "A") return;
      const fn = acts[target.dataset.act || ""];
      if (fn) fn();
    };
    document.addEventListener("click", onClick);

    const onKey = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || el?.isContentEditable) return;
      if (el?.closest(".tablist")) {
        if (event.key === "ArrowRight" || event.key === "ArrowDown") { event.preventDefault(); setTab(tab + 1, true); }
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") { event.preventDefault(); setTab(tab - 1, true); }
        else if (event.key === "Home") { event.preventDefault(); setTab(0, true); }
        else if (event.key === "End") { event.preventDefault(); setTab(TABS.length - 1, true); }
        return;
      }
      if (event.key === "ArrowLeft") { event.preventDefault(); acts.prev(); }
      else if (event.key === "ArrowRight") { event.preventDefault(); acts.next(); }
      else if (event.key === "ArrowUp") { event.preventDefault(); acts["tab-prev"](); }
      else if (event.key === "ArrowDown") { event.preventDefault(); acts["tab-next"](); }
      else if (mode === "index" && (event.key === "Enter" || event.key.toLowerCase() === "a")) { event.preventDefault(); acts.open(); }
      else if (event.key === "Escape" || event.key.toLowerCase() === "b") { event.preventDefault(); acts.back(); }
    };
    document.addEventListener("keydown", onKey);

    let startX = 0;
    const onTouchStart = (event: TouchEvent) => { startX = event.changedTouches[0]?.clientX || 0; };
    const onTouchEnd = (event: TouchEvent) => {
      if (mode !== "entry") return;
      const endX = event.changedTouches[0]?.clientX || 0;
      const delta = endX - startX;
      if (delta > 50) acts.prev();
      else if (delta < -50) acts.next();
    };
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });

    const filters = { party: "", chamber: "", state: "", committee: "" };
    const applyFilters = () => {
      document.querySelectorAll<HTMLElement>("#grid .card").forEach((card) => {
        const show = (!filters.party || card.dataset.party === filters.party)
          && (!filters.chamber || card.dataset.chamber === filters.chamber)
          && (!filters.state || card.dataset.state === filters.state)
          && (!filters.committee || (card.dataset.committees || "").split("|").includes(filters.committee));
        card.hidden = !show;
      });
      const visible = cards().length;
      const count = document.getElementById("result-count");
      if (count) count.textContent = "Showing " + visible + " of " + total + " entries";
      cursor = 0;
      paintCursor(false);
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
    document.getElementById("filters")?.addEventListener("click", onFilter);
    document.getElementById("state-filter")?.addEventListener("change", onSelect);
    document.getElementById("committee-filter")?.addEventListener("change", onSelect);
    if (mode === "index") applyFilters();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    return () => {
      window.clearTimeout(bootTimer);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchend", onTouchEnd);
    };
  }, [mode, slug, total, slugs, prevHref, nextHref]);

  return null;
}
