/** Public corrections log: append-only amendments and retractions. */

const HARD_REMOVE_REASONS = new Set(["legal", "privacy", "pii"]);

function day(value) {
  const match = String(value || "").match(/^\d{4}-\d{2}-\d{2}$/);
  return match ? match[0] : "";
}

function text(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function noteKind(value) {
  return value === "amended" || value === "retracted" ? value : "";
}

export function canHardRemove(reason) {
  return HARD_REMOVE_REASONS.has(String(reason || "").trim().toLowerCase());
}

export function normalizeFollowUp(note) {
  if (!note || typeof note !== "object") return null;
  const date = day(note.date);
  const kind = noteKind(note.kind);
  const body = text(note.note);
  if (!date || !kind || !body) return null;
  const follow = { date, kind, note: body };
  if (text(note.now)) follow.now = text(note.now);
  if (typeof note.source === "string" && note.source.startsWith("https://")) follow.source = note.source;
  return follow;
}

export function normalizeCorrectionEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const date = day(entry.date);
  const page = text(entry.page);
  const was = text(entry.was);
  const now = text(entry.now);
  const source = typeof entry.source === "string" ? entry.source : "";
  if (!date || !page || !was || !now || !source.startsWith("https://")) return null;
  let rawNotes = entry.amendments;
  if (typeof rawNotes === "string") {
    try { rawNotes = JSON.parse(rawNotes); } catch { rawNotes = []; }
  }
  const amendments = Array.isArray(rawNotes)
    ? rawNotes.map(normalizeFollowUp).filter(Boolean)
    : [];
  let status = entry.status === "amended" || entry.status === "retracted" ? entry.status : "accepted";
  if (amendments.some((item) => item.kind === "retracted")) status = "retracted";
  else if (amendments.some((item) => item.kind === "amended") && status === "accepted") status = "amended";
  return {
    id: typeof entry.id === "string" ? entry.id : "",
    date,
    page,
    was,
    now,
    source,
    status,
    amendments,
  };
}

export function publicCorrectionView(entry) {
  const normalized = normalizeCorrectionEntry(entry);
  if (!normalized) return null;
  return {
    date: normalized.date,
    page: normalized.page,
    was: normalized.was,
    now: normalized.now,
    source: normalized.source,
    status: normalized.status,
    amendments: normalized.amendments.map((item) => ({ ...item })),
  };
}

export function appendFollowUp(entry, note) {
  const current = normalizeCorrectionEntry(entry);
  const follow = normalizeFollowUp(note);
  if (!current || !follow) return null;
  const amendments = current.amendments.concat([follow]);
  return normalizeCorrectionEntry({
    ...current,
    status: follow.kind,
    amendments,
  });
}

export function silentRewrite(entry, patch) {
  const current = normalizeCorrectionEntry(entry);
  if (!current) return { ok: false, reason: "invalid" };
  if (patch && (patch.was || patch.now || patch.source || patch.page || patch.date)) {
    return { ok: false, reason: "append-only" };
  }
  return { ok: true, entry: current };
}

export function hardRemoveEntry(entries, id, reason) {
  if (!canHardRemove(reason)) return { ok: false, reason: "reserved", entries: entries.slice() };
  const next = [];
  let removed = false;
  for (const entry of entries) {
    const normalized = normalizeCorrectionEntry(entry);
    if (normalized && (normalized.id === id || (!normalized.id && entry === id))) {
      removed = true;
      continue;
    }
    next.push(entry);
  }
  return removed ? { ok: true, entries: next } : { ok: false, reason: "missing", entries: entries.slice() };
}

export function correctionLogLines(entry) {
  const view = publicCorrectionView(entry);
  if (!view) return [];
  const lines = [
    {
      kind: "original",
      date: view.date,
      text: view.page + ": “" + view.was + "” → “" + view.now + "”",
      source: view.source,
    },
  ];
  for (const note of view.amendments) {
    const label = note.kind === "retracted" ? "Retracted" : "Amended";
    lines.push({
      kind: note.kind,
      date: note.date,
      text: label + " " + note.date + ": " + note.note,
      source: note.source || "",
    });
  }
  return lines;
}
