import { NextResponse } from "next/server";
import { healthHeaders, healthStatus } from "@/lib/health.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET() {
  const headers = healthHeaders();
  return NextResponse.json(healthStatus(), {
    headers: {
      "Cache-Control": headers["cache-control"],
      "X-Robots-Tag": headers["x-robots-tag"],
    },
  });
}
