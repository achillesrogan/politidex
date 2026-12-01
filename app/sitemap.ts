import type { MetadataRoute } from "next";
import { loadCatalog } from "@/lib/handheld.mjs";
import { SITE } from "@/lib/site";
import { sitemapPaths } from "@/lib/seo.mjs";

export default function sitemap(): MetadataRoute.Sitemap {
  const slugs = loadCatalog().members.map((row) => row.person.slug);
  const base = SITE.url.replace(/\/$/, "");
  return sitemapPaths(slugs).map((path) => ({
    url: base + path,
    changeFrequency: path.startsWith("/p/") ? "weekly" : "daily",
    priority: path.startsWith("/p/") ? 0.6 : 0.8,
  }));
}
