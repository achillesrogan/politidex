import type { Viewport } from "next";
import SiteFrame from "@/components/SiteFrame";

export const viewport: Viewport = { themeColor: "#1c4f58" };

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteFrame>{children}</SiteFrame>;
}
