import { NextResponse } from "next/server";
import { electionOffices } from "@/lib/geo-files.mjs";

export async function GET() {
  const doc = electionOffices();
  if (!doc) {
    return NextResponse.json({ present: false, offices: {} }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
  }
  return NextResponse.json({ present: true, ...doc }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
}
