import { teaserCacheRoutes } from "./lib/bot-limit.mjs";

const dataOn = process.env.POLITIDEX_DATA !== "0";
const EDGE_CACHE = "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800";
const PRIVATE_NO_STORE = "private, no-store";
// Later Cache-Control entries win when more than one source matches.
const PRIVATE_SOURCES = ["/corrections", "/login", "/login/:path*", "/account", "/account/:path*", "/reply", "/reply/:path*", "/api/:path*"];
/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  env: { POLITIDEX_DATA: dataOn ? "1" : "0" },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ]},
    ...teaserCacheRoutes(),
    { source: "/((?!_next/).*)", headers: [{ key: "Cache-Control", value: EDGE_CACHE }] },
    ...PRIVATE_SOURCES.map((source) => ({ source, headers: [{ key: "Cache-Control", value: PRIVATE_NO_STORE }] })),
    { source: "/api/entry/:slug", headers: [{ key: "Cache-Control", value: EDGE_CACHE }] },
    { source: "/api/moneyflow", headers: [{ key: "Cache-Control", value: EDGE_CACHE }] },
    { source: "/api/entry/:slug/deep", headers: [{ key: "Cache-Control", value: PRIVATE_NO_STORE }] },
    ];
  },
  async redirects() {
    return [
      { source: "/research-methodology", destination: "/methodology", permanent: false },
      { source: "/politicians", destination: "/", permanent: false },
      { source: "/investigate", destination: "/", permanent: false },
      { source: "/search", destination: "/", permanent: false },
      { source: "/influence-networks", destination: "/", permanent: false },
      { source: "/elections-2026", destination: "/", permanent: false },
      { source: "/elect/:slug", destination: "/", permanent: false },
      { source: "/money-flow", destination: "/", permanent: false },
      { source: "/connections", destination: "/", permanent: false },
      { source: "/politi-matrix", destination: "/", permanent: false },
      { source: "/compare", destination: "/", permanent: false },
      { source: "/people", destination: "/", permanent: false },
      { source: "/login", destination: "/", permanent: false },
      { source: "/sign-in", destination: "/", permanent: false },
      { source: "/auth", destination: "/", permanent: false },
    ];
  },
};
