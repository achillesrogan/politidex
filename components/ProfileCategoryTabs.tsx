"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

export type ProfileTab = { id: string; label: string };

const HASH_TAB: Record<string, string> = {
  overview: "record",
  path: "path",
  "prior-roles": "path",
  record: "record",
  actions: "record",
  "voting-record": "record",
  post: "post",
  posts: "post",
  "statements-summary": "post",
  bills: "bills",
  "bills-summary": "bills",
  cosponsors: "bills",
  givers: "givers",
  give: "givers",
  backers: "givers",
  "backers-summary": "givers",
  "money-flow": "givers",
  connections: "connections",
  sources: "sources",
  compare: "record",
};

function tabForHash(hash: string, available: Set<string>) {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  if (!id) return null;
  if (available.has(id)) return id;
  const mapped = HASH_TAB[id];
  if (mapped && available.has(mapped)) return mapped;
  const target = document.getElementById(id);
  const panel = target?.closest<HTMLElement>("[data-profile-panel]");
  const panelId = panel?.dataset.profilePanel;
  if (panelId && available.has(panelId)) return panelId;
  return null;
}

export default function ProfileCategoryTabs({
  tabs,
  panels,
  defaultTab,
}: {
  tabs: ProfileTab[];
  panels: Record<string, ReactNode>;
  defaultTab?: string;
}) {
  const available = useMemo(() => new Set(tabs.map((tab) => tab.id)), [tabs]);
  const fallback = defaultTab && available.has(defaultTab) ? defaultTab : tabs[0]?.id || "record";
  const [active, setActive] = useState(fallback);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    const applyHash = (scroll: boolean) => {
      const next = tabForHash(window.location.hash, available);
      if (next) setActive(next);
      if (!scroll) return;
      const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
      const target = id ? document.getElementById(id) : null;
      if (target) window.requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
    };
    applyHash(Boolean(window.location.hash));
    const onHash = () => applyHash(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [available]);

  useEffect(() => {
    if (!available.has(active) && tabs[0]) setActive(tabs[0].id);
  }, [active, available, tabs]);

  useEffect(() => {
    const button = document.getElementById("profile-tab-" + active);
    const list = button?.closest<HTMLElement>(".profile-tablist");
    if (!button || !list) return;
    const left = button.offsetLeft;
    const right = left + button.offsetWidth;
    if (left < list.scrollLeft) list.scrollLeft = Math.max(0, left - 8);
    else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth + 8;
  }, [active]);

  const move = (index: number, focus = false) => {
    if (!tabs.length) return;
    const next = (index + tabs.length) % tabs.length;
    setActive(tabs[next].id);
    if (focus) document.getElementById("profile-tab-" + tabs[next].id)?.focus();
  };

  return (
    <div className="profile-tabs" data-tabs-ready={ready ? "true" : undefined}>
      <div
        className="profile-tablist"
        role="tablist"
        aria-label="Profile categories"
        onKeyDown={(event) => {
          const index = tabs.findIndex((tab) => tab.id === active);
          if (event.key === "ArrowRight" || event.key === "ArrowDown") {
            event.preventDefault();
            move(index + 1, true);
          } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
            event.preventDefault();
            move(index - 1, true);
          } else if (event.key === "Home") {
            event.preventDefault();
            move(0, true);
          } else if (event.key === "End") {
            event.preventDefault();
            move(tabs.length - 1, true);
          }
        }}
      >
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={"profile-tab-" + tab.id}
              aria-controls={"profile-panel-" + tab.id}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => {
                setActive(tab.id);
                if (window.location.hash !== "#" + tab.id) {
                  history.replaceState(null, "", "#" + tab.id);
                }
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <div
            key={tab.id}
            className="profile-panel"
            role="tabpanel"
            id={"profile-panel-" + tab.id}
            data-profile-panel={tab.id}
            aria-labelledby={"profile-tab-" + tab.id}
            hidden={ready ? !selected : undefined}
          >
            {panels[tab.id]}
          </div>
        );
      })}
    </div>
  );
}
