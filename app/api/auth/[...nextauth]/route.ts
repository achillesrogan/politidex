import { NextRequest, NextResponse } from "next/server";
import { getAuth } from "@/auth";
import { consumeDbSignInLimit } from "@/lib/accounts-db.mjs";
import { trustedRequestIp } from "@/lib/auth-account.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unavailable() {
  return NextResponse.json({ error: "Sign-in is not available yet" }, { status: 503 });
}

async function handle(req: NextRequest, method: "GET" | "POST") {
  const next = getAuth();
  if (!next) return unavailable();
  if (method === "POST" && new URL(req.url).pathname.endsWith("/signin/resend")) {
    const form = await req.clone().formData().catch(() => null);
    const email = String(form?.get("email") || "");
    const ip = await trustedRequestIp(req.headers);
    let decision = { ok: false };
    try {
      decision = email ? await consumeDbSignInLimit({ email, ip }) : { ok: true };
    } catch {
      decision = { ok: false };
    }
    if (email && !decision.ok) {
      return NextResponse.redirect(new URL("/login?limited=1", req.url), 303);
    }
  }
  return next.handlers[method](req);
}

export function GET(req: NextRequest) {
  return handle(req, "GET");
}

export function POST(req: NextRequest) {
  return handle(req, "POST");
}
