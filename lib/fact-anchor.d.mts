export function factAnchor(id: string | null | undefined): string;
export function uniqueFactAnchor(id: string | null | undefined, seen?: Map<string, number>): string;
export function factHref(path: string, id: string | null | undefined): string;
