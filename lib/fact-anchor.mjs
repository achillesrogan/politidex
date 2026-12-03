export function factAnchor(id) {
  const clean = String(id || "").replace(/[^A-Za-z0-9._:-]/g, "");
  return clean ? "fact-" + clean : "";
}

export function factHref(path, id) {
  const anchor = factAnchor(id);
  const base = String(path || "").split("#")[0].split("?")[0];
  return anchor ? base + "#" + anchor : base;
}
