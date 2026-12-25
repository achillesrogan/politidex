import { NextResponse } from "next/server";
import { zipDistricts } from "@/lib/geo-files.mjs";

/** Full ZIP/ZCTA crosswalk. The visitor ZIP is never read from the request. */
export async function GET() {
  const doc = zipDistricts();
  if (!doc) {
    return NextResponse.json({ present: false, zips: {} }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
  }
  return NextResponse.json({ present: true, ...doc }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
}
