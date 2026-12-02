import { loadCatalog } from "@/lib/handheld.mjs";
import { indexingAllowed, sitemapXml } from "@/lib/seo.mjs";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

export function GET() {
  const slugs = loadCatalog().members.map((row: { person: { slug: string } }) => row.person.slug);
  const xml = sitemapXml(process.env, slugs, SITE.url);
  if (!xml) {
    return new Response("Not found", {
      status: 404,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
