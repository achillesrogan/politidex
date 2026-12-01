import { HEADLINE_ITEMS, headlinesFeed } from "@/lib/headlines.mjs";

export const dynamic = "force-static";

export function GET() {
  const xml = headlinesFeed({ siteUrl: "https://www.politidex.icu", items: HEADLINE_ITEMS });
  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
