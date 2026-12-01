"use client";

import { useEffect, useState } from "react";
import { DISPLAY_KEY, readDisplay, writeDisplay } from "@/lib/display.mjs";

function apply(value: { text: string; density: string }) {
  document.documentElement.dataset.text = value.text;
  document.documentElement.dataset.density = value.density;
}

export default function DisplayPrefs() {
  const [value, setValue] = useState({ text: "base", density: "regular" });
  useEffect(() => {
    const next = readDisplay(window.localStorage.getItem(DISPLAY_KEY));
    setValue(next);
    apply(next);
  }, []);
  function choose(partial: { text?: string; density?: string }) {
    const next = writeDisplay({ ...value, ...partial });
    window.localStorage.setItem(DISPLAY_KEY, JSON.stringify(next));
    setValue(next);
    apply(next);
  }
  return (
    <fieldset className="display-prefs">
      <legend>Display</legend>
      <span>Text</span>
      <button type="button" aria-pressed={value.text === "base"} onClick={() => choose({ text: "base" })}>Base</button>
      <button type="button" aria-pressed={value.text === "large"} onClick={() => choose({ text: "large" })}>Large</button>
      <span>Density</span>
      <button type="button" aria-pressed={value.density === "regular"} onClick={() => choose({ density: "regular" })}>Regular</button>
      <button type="button" aria-pressed={value.density === "compact"} onClick={() => choose({ density: "compact" })}>Compact</button>
    </fieldset>
  );
}
