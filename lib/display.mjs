// Display preferences stay in the browser. They are not an account field.

export const DISPLAY_KEY = "px_display";

export function readDisplay(raw) {
  const fallback = { text: "base", density: "regular" };
  try {
    const parsed = JSON.parse(String(raw || ""));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
    if (Object.keys(parsed).sort().join(",") !== "density,text") return fallback;
    if (parsed.text !== "base" && parsed.text !== "large") return fallback;
    if (parsed.density !== "regular" && parsed.density !== "compact") return fallback;
    return { text: parsed.text, density: parsed.density };
  } catch {
    return fallback;
  }
}

export function writeDisplay(value) {
  return readDisplay(JSON.stringify({
    text: value && value.text,
    density: value && value.density,
  }));
}
