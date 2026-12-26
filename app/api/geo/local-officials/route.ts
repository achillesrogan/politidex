import { NextResponse } from "next/server";
import { localOfficialsSnapshot } from "@/lib/geo-files.mjs";

/** Compact Houston / Harris County official index for client-side ZIP matching. No ZIP is read. */
export async function GET() {
  const doc = localOfficialsSnapshot();
  if (!doc) {
    return NextResponse.json({ present: false, officials: [] }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
  }
  return NextResponse.json({ present: true, ...doc }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
}
