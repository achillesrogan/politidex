export function canHardRemove(reason: string | null | undefined): boolean;
export function normalizeFollowUp(note: unknown): { date: string; kind: string; note: string; now?: string; source?: string } | null;
export function normalizeCorrectionEntry(entry: unknown): {
  id: string;
  date: string;
  page: string;
  was: string;
  now: string;
  source: string;
  status: string;
  amendments: { date: string; kind: string; note: string; now?: string; source?: string }[];
} | null;
export function publicCorrectionView(entry: unknown): {
  date: string;
  page: string;
  was: string;
  now: string;
  source: string;
  status: string;
  amendments: { date: string; kind: string; note: string; now?: string; source?: string }[];
} | null;
export function appendFollowUp(entry: unknown, note: unknown): ReturnType<typeof normalizeCorrectionEntry>;
export function silentRewrite(entry: unknown, patch: unknown): { ok: boolean; reason?: string; entry?: ReturnType<typeof normalizeCorrectionEntry> };
export function hardRemoveEntry(entries: unknown[], id: string, reason: string): { ok: boolean; reason?: string; entries: unknown[] };
export function correctionLogLines(entry: unknown): { kind: string; date: string; text: string; source: string }[];
