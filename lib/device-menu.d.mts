export const PRIMARY_TABS: { id: string; href: string; label: string }[];
export const MORE_LINKS: { href: string; label: string }[];
export const HIDDEN_ROUTES: string[];
export const RETIRED_TOOL_ROUTES: string[];
export function activeTab(pathname: string): string | null;
