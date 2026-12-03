export const DISPLAY_KEY: string;
export function readDisplay(raw: string | null | undefined): { text: "base" | "large"; density: "regular" | "compact" };
export function writeDisplay(value: { text?: string; density?: string } | null | undefined): { text: "base" | "large"; density: "regular" | "compact" };
