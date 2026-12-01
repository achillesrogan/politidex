import { NextRequest, NextResponse } from "next/server";
import { getAuth } from "@/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unavailable() {
  return NextResponse.json({ error: "Sign-in is not available yet" }, { status: 503 });
}

export function GET(req: NextRequest) {
  const next = getAuth();
  if (!next) return unavailable();
  return next.handlers.GET(req);
}

export function POST(req: NextRequest) {
  const next = getAuth();
  if (!next) return unavailable();
  return next.handlers.POST(req);
}
