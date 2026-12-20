import { NextResponse, type NextRequest } from "next/server";
import { trustedRequestIp } from "@/lib/request-ip.mjs";
import { BOT_PEOPLE_KIND, BOT_PEOPLE_LIMIT, enforceBotLimit, peopleLimitMode, sharedBotMemory } from "@/lib/bot-limit.mjs";

// The catalog stays a static page. This check runs before the cached HTML is
// returned. It does not set a cookie, so a normal response can stay CDN-cached.
// The counter is in this instance. A shared network address shares the ceiling.
export async function middleware(request: NextRequest) {
  const mode = peopleLimitMode(process.env);
  if (mode === "idle") return NextResponse.next();
  const ip = await trustedRequestIp(request.headers);
  const limited = await enforceBotLimit({
    mode,
    env: process.env,
    ip,
    store: sharedBotMemory(),
    kind: BOT_PEOPLE_KIND,
    limit: BOT_PEOPLE_LIMIT,
  });
  if (limited.status === 200) return NextResponse.next();
  const message = limited.status === 429 ? "Too many requests." : "This page is not available right now.";
  return new NextResponse(message, {
    status: limited.status,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

export const config = { matcher: ["/", "/people"] };
