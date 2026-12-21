import { NextResponse } from "next/server";
import { signInReady } from "@/lib/auth-account.mjs";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    { ready: signInReady(process.env) },
    { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } },
  );
}
