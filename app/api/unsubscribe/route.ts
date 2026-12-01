import { NextRequest, NextResponse } from "next/server";
import { clearNewsletterById } from "@/lib/accounts-db.mjs";
import { readUnsubscribe } from "@/lib/auth-account.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function unsubscribe(request: NextRequest) {
  const token = new URL(request.url).searchParams.get("t") || "";
  const secret = process.env.AUTH_SECRET || "";
  const userId = readUnsubscribe(secret, token);
  if (!userId) {
    return new NextResponse("This unsubscribe link is not valid.", {
      status: 400,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  try {
    await clearNewsletterById(userId);
  } catch {
    return new NextResponse("The preference could not be saved.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  return new NextResponse("You are unsubscribed. No newsletter is sent by this site yet.", {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

export function GET(request: NextRequest) {
  return unsubscribe(request);
}

export function POST(request: NextRequest) {
  return unsubscribe(request);
}
