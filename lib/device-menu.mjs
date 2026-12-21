export const PRIMARY_TABS = [
  { id: "browse", href: "/", label: "Browse" },
  { id: "more", href: "/more", label: "More" },
];

export const MORE_LINKS = [
  { href: "/about", label: "About" },
  { href: "/methodology", label: "Methodology" },
  { href: "/corrections", label: "Corrections" },
  { href: "/data-sources", label: "Data sources" },
  { href: "/definitions", label: "Definitions" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
];

export const HIDDEN_ROUTES = [
  "/analytics",
  "/forecasts",
  "/trending",
  "/politi-matrix",
  "/compare",
  "/money-flow",
  "/connections",
  "/people",
  "/login",
  "/sign-in",
  "/auth",
];

export const RETIRED_TOOL_ROUTES = ["/money-flow", "/connections", "/politi-matrix", "/compare", "/people", "/login", "/sign-in", "/auth"];

const SECTIONS = {
  browse: ["/", "/people", "/search", "/p/"],
  more: ["/more", "/about", "/methodology", "/data-sources", "/corrections", "/definitions", "/privacy", "/terms", "/account", "/org/"],
};

function matches(path, prefix) {
  if (prefix === "/") return path === "/";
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
