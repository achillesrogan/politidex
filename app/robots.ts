import type { MetadataRoute } from "next";
import { robotsRules } from "@/lib/seo.mjs";

// noindex stays on every page. Search engines may fetch so they can see that tag.
// Known AI crawlers are blocked here.
export default function robots(): MetadataRoute.Robots {
  return { rules: robotsRules() };
}
