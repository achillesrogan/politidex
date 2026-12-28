import { NextResponse } from "next/server";
import {
  ADDRESS_LOOKUP_DENIED,
  ADDRESS_LOOKUP_INVALID,
  ADDRESS_LOOKUP_TIMEOUT_MS,
  ADDRESS_LOOKUP_UNAVAILABLE,
  addressLookupHeaders,
  censusGeocoderUrl,
  createAddressLookupLimiter,
  emptyAddressLookup,
  extractZipFromText,
  parseCensusGeocoderResponse,
  validateAddressInput,
} from "@/lib/geo-address.mjs";
import { trustedRequestIp } from "@/lib/request-ip.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const limiter = createAddressLookupLimiter();

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: addressLookupHeaders() });
}

function clientKey(request: Request) {
  const headers = request.headers;
  return trustedRequestIp(headers) || "anon";
}

export function GET() {
  return new NextResponse(JSON.stringify({ error: "method not allowed" }), {
    status: 405,
    headers: {
      ...addressLookupHeaders(),
      Allow: "POST",
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export async function POST(request: Request) {
  if (!limiter.allow(await Promise.resolve(clientKey(request)))) {
    return json(ADDRESS_LOOKUP_DENIED, 429);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json(ADDRESS_LOOKUP_INVALID, 400);
  }

  const addressValue = payload && typeof payload === "object" ? (payload as { address?: unknown }).address : undefined;
  const checked = validateAddressInput(addressValue);
  if (!checked.ok) return json(ADDRESS_LOOKUP_INVALID, 400);

  const fallbackZip = extractZipFromText(checked.address);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ADDRESS_LOOKUP_TIMEOUT_MS);
  try {
    const upstream = await fetch(censusGeocoderUrl(checked.address), {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!upstream.ok) return json({ ...emptyAddressLookup(fallbackZip), error: ADDRESS_LOOKUP_UNAVAILABLE.error }, 503);
    let census: unknown;
    try {
      census = await upstream.json();
    } catch {
      return json({ ...emptyAddressLookup(fallbackZip), error: ADDRESS_LOOKUP_UNAVAILABLE.error }, 503);
    }
    return json(parseCensusGeocoderResponse(census, fallbackZip));
  } catch {
    return json({ ...emptyAddressLookup(fallbackZip), error: ADDRESS_LOOKUP_UNAVAILABLE.error }, 503);
  } finally {
    clearTimeout(timer);
  }
}
