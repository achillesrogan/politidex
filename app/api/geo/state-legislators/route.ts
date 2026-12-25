import { NextResponse } from "next/server";
import { stateLegislatorsSnapshot } from "@/lib/geo-files.mjs";

/** Compact Texas legislator index for client-side ZIP matching. No ZIP is read. */
export async function GET() {
  const doc = stateLegislatorsSnapshot();
  if (!doc) {
    return NextResponse.json({ present: false, legislators: [], vacant: { sldu: [], sldl: [] } }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
  }
  return NextResponse.json({ present: true, ...doc }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
}
