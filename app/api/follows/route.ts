import { NextResponse } from "next/server";
import { followsEnabled } from "@/lib/follows.mjs";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

export function GET() {
  if (!followsEnabled(process.env)) {
    return NextResponse.json({ error: "not available" }, { status: 404, headers });
  }
  return NextResponse.json({ follows: [] }, { headers });
}
