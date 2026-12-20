"use client";

import { useEffect } from "react";

function openHashedSection() {
  const hash = decodeURIComponent(window.location.hash.replace(/^#/, ""));
  if (!hash) return;
  const target = document.getElementById(hash);
  if (!target) return;
  let node: HTMLElement | null = target;
  while (node) {
    if (node instanceof HTMLDetailsElement) node.open = true;
    node = node.parentElement;
  }
}

export default function HashFolds() {
  useEffect(() => {
    openHashedSection();
    window.addEventListener("hashchange", openHashedSection);
    return () => window.removeEventListener("hashchange", openHashedSection);
  }, []);
  return null;
}
