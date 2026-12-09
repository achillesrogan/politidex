export function factAnchor(id) {
  const clean = String(id || "").replace(/[^A-Za-z0-9._:-]/g, "");
  return clean ? "fact-" + clean : "";
}

export function uniqueFactAnchor(id, seen) {
  const base = factAnchor(id);
  if (!base) return "";
  const counts = seen || new Map();
  const n = (counts.get(base) || 0) + 1;
  counts.set(base, n);
  return n === 1 ? base : base + "-" + n;
}

export function factHref(path, id) {
  const anchor = factAnchor(id);
  const base = String(path || "").split("#")[0].split("?")[0];
  return anchor ? base + "#" + anchor : base;
}
