import type { MetadataRoute } from "next";
import { indexingAllowed, robotsRules } from "@/lib/seo.mjs";
import { SITE } from "@/lib/site";

// noindex stays on every page. robots.txt stays block-all until indexing is explicitly allowed.
export default function robots(): MetadataRoute.Robots {
  if (!indexingAllowed(process.env)) return { rules: robotsRules(process.env) };
  return {
    rules: robotsRules(process.env),
    sitemap: SITE.url.replace(/\/$/, "") + "/sitemap.xml",
  };
}
