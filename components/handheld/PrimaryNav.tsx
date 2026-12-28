"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { MORE_LINKS, PRIMARY_TABS, activeTab } from "@/lib/device-menu.mjs";
import { classifySearchInput, setPendingMainSearch } from "@/lib/geo-lookup.mjs";
import HeaderSignIn from "./HeaderSignIn";

const DESKTOP_NAV = "(min-width: 901px)";

function tabClass(current: string | null, id: string) {
  return current === id ? "page" : undefined;
}

export default function PrimaryNav() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const current = activeTab(pathname);
  const [desktop, setDesktop] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const tabs = PRIMARY_TABS.filter((tab) => tab.id !== "more");
  const moreTab = PRIMARY_TABS.find((tab) => tab.id === "more");

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_NAV);
    const sync = () => {
      setDesktop(media.matches);
      if (!media.matches) setOpen(false);
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const first = wrapRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    first?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function menuItems() {
    return [...(wrapRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') || [])];
  }

  function onButtonKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
    }
  }

  function onMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const items = menuItems();
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Tab") {
      const leavingForward = !event.shiftKey && index === items.length - 1;
      const leavingBack = event.shiftKey && index <= 0;
      if (leavingForward || leavingBack) setOpen(false);
    }
  }

  function onWrapBlur(event: React.FocusEvent<HTMLDivElement>) {
    if (!open) return;
    const next = event.relatedTarget as Node | null;
    if (next && wrapRef.current?.contains(next)) return;
    setOpen(false);
  }

  return (
    <nav className="primary-nav" aria-label="Primary">
      {tabs.map((tab) => (
        <Link key={tab.id} href={tab.href} aria-current={tabClass(current, tab.id)}>{tab.label}</Link>
      ))}
      {desktop ? (
        <div className="more-menu" ref={wrapRef} onBlur={onWrapBlur}>
          <button
            ref={buttonRef}
            type="button"
            className="more-toggle"
            aria-expanded={open}
            aria-haspopup="menu"
            aria-controls={open ? menuId : undefined}
            aria-current={tabClass(current, "more")}
            onClick={() => setOpen((value) => !value)}
            onKeyDown={onButtonKeyDown}
          >
            {moreTab?.label || "More"}
          </button>
          {open ? (
            <div className="more-panel" id={menuId} role="menu" aria-label="More" onKeyDown={onMenuKeyDown}>
              {MORE_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  aria-current={pathname === item.href || pathname.startsWith(item.href + "/") ? "page" : undefined}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <Link href={moreTab?.href || "/more"} aria-current={tabClass(current, "more")}>{moreTab?.label || "More"}</Link>
      )}
      <HeaderSignIn />
      <form
        className="nav-search"
        action="/"
        method="get"
        role="search"
        onSubmit={(event) => {
          const input = event.currentTarget.querySelector<HTMLInputElement>("#nav-search");
          const value = input?.value || "";
          const kind = classifySearchInput(value).kind;
          if (kind === "zip" || kind === "address") {
            event.preventDefault();
            setPendingMainSearch(value);
            router.push("/");
          }
        }}
      >
        <label className="visually-hidden" htmlFor="nav-search">Search officials</label>
        <input id="nav-search" name="q" type="search" placeholder="Name" />
        <button type="submit">Search</button>
      </form>
    </nav>
  );
}
