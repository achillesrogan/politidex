export const PRIMARY_TABS = [
  { id: "browse", href: "/people", label: "Browse" },
  { id: "search", href: "/search", label: "Search" },
  { id: "compare", href: "/compare", label: "Compare" },
  { id: "money", href: "/money-flow", label: "Money" },
  { id: "more", href: "/more", label: "More" },
];

export const MORE_LINKS = [
  { href: "/connections", label: "Connections" },
  { href: "/about", label: "About" },
  { href: "/methodology", label: "Methodology" },
  { href: "/data-sources", label: "Data sources" },
  { href: "/corrections", label: "Corrections" },
  { href: "/definitions", label: "Definitions" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/login", label: "Sign in" },
];

export const HIDDEN_ROUTES = ["/analytics", "/forecasts", "/trending", "/politi-matrix"];

const SECTIONS = {
  browse: ["/people", "/p/"],
  search: ["/search"],
  compare: ["/compare"],
  money: ["/money-flow"],
  more: ["/more", "/connections", "/about", "/methodology", "/data-sources", "/corrections", "/definitions", "/privacy", "/terms", "/login", "/account", "/org/"],
};

function matches(path, prefix) {
  if (prefix.endsWith("/")) return path.startsWith(prefix);
  return path === prefix || path.startsWith(prefix + "/");
}

export function activeTab(pathname) {
  const path = pathname || "/";
  for (const tab of PRIMARY_TABS) {
    if ((SECTIONS[tab.id] || []).some((prefix) => matches(path, prefix))) return tab.id;
  }
  return null;
}
