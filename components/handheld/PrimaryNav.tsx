"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PRIMARY_TABS, activeTab } from "@/lib/device-menu.mjs";

export default function PrimaryNav() {
  const current = activeTab(usePathname() || "/");
  return (
    <nav className="primary-nav" aria-label="Primary">
      {PRIMARY_TABS.map((tab) => (
        <Link key={tab.id} href={tab.href} aria-current={current === tab.id ? "page" : undefined}>{tab.label}</Link>
      ))}
      <form className="nav-search" action="/search" method="get" role="search">
        <label className="visually-hidden" htmlFor="nav-search">Search officials</label>
        <input id="nav-search" name="q" type="search" placeholder="Name" />
        <button type="submit">Search</button>
      </form>
    </nav>
  );
}
