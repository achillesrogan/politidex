import type { Viewport } from "next";
import "../handheld.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1c4f58", viewportFit: "cover" };

export default function FieldLayout({ children }: { children: React.ReactNode }) {
  return children;
}
