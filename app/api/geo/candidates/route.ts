import { NextResponse } from "next/server";
import { candidatesSnapshot } from "@/lib/geo-files.mjs";

/** Candidate filings for client-side ZIP matching. No ZIP is read from the request. */
export async function GET() {
  const doc = candidatesSnapshot();
  if (!doc) {
    return NextResponse.json({ present: false, candidates: [] }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
  }
  return NextResponse.json({ present: true, ...doc }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
}
