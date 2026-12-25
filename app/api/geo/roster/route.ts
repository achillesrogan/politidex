import { NextResponse } from "next/server";
import { rosterSnapshot } from "@/lib/geo-files.mjs";

export async function GET() {
  return NextResponse.json(rosterSnapshot(), { headers: { "Cache-Control": "public, max-age=0, s-maxage=86400" } });
}
