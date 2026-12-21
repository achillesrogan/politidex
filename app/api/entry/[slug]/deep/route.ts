import { NextRequest, NextResponse } from "next/server";
import { getAuth } from "@/auth";
import { verified } from "@/lib/data";
import { entryDeep } from "@/lib/handheld.mjs";
import { renderedSourceHref } from "@/lib/source-href.mjs";
import { trustedRequestIp } from "@/lib/request-ip.mjs";
import { consumeDbBotLimit, readTasteEntries, writeTasteEntries } from "@/lib/accounts-db.mjs";
import { BOT_DEEP_KIND, BOT_DEEP_LIMIT, BOT_DENIED, BOT_UNAVAILABLE, botLimitMode } from "@/lib/bot-limit.mjs";
import { TASTE_COOKIE, TASTE_COOKIE_MAX_AGE_SECONDS, deepGateMode, deniedBody, gateResult, tasteIpHash, unavailableBody } from "@/lib/taste.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cite(claimId: string | null | undefined) {
  const claim = verified(claimId);
  const href = renderedSourceHref(claim);
  if (!claim || !href) return null;
  return { source: href, retrieved: claim.retrieved_at, sourceName: claim.source_name };
}

function deepJson(slug: string) {
  const deep = entryDeep(slug);
  if (!deep) return null;
  return {
    slug: deep.slug,
    kind: deep.kind || null,
    chamber: deep.chamber || null,
    stats: (deep.stats || []).map((stat: { label: string; display: string | null; raw: number | null; max: number; claim?: string | null; source?: string | null; retrieved?: string | null; note?: string; applicable?: boolean }) => {
      const cited = cite(stat.claim);
      return {
        label: stat.label,
        display: stat.display,
        raw: stat.raw,
        max: stat.max,
        note: stat.note || "",
        applicable: stat.applicable !== false,
        source: cited ? cited.source : stat.source || null,
        retrieved: cited ? cited.retrieved : stat.retrieved || null,
        sourceName: cited ? cited.sourceName : null,
      };
    }),
    posts: (deep.posts || []).map((item: { name: string; role: string; claim?: string }) => ({ name: item.name, role: item.role, cite: cite(item.claim) })),
    bills: (deep.bills || []).map((bill: { label: string; title: string | null; date: string | null; url: string | null; claim: string }) => ({
      label: bill.label, title: bill.title, date: bill.date, url: bill.url, cite: cite(bill.claim),
    })),
    givers: (deep.givers || []).map((giver: { name: string; amount: number; count: number; url: string | null; claim: string }) => ({
      name: giver.name, amount: giver.amount, count: giver.count, url: giver.url, cite: cite(giver.claim),
    })),
    career: deep.career ? {
      terms: (deep.career.terms || []).map((term: { text: string; href: string; retrieved_at: string; source_name: string }) => ({
        text: term.text, href: term.href, retrieved: term.retrieved_at, sourceName: term.source_name,
      })),
      priorRoles: (deep.career.priorRoles || []).map((role: { text: string; href: string; retrieved_at: string; source_name: string }) => ({
        text: role.text, href: role.href, retrieved: role.retrieved_at, sourceName: role.source_name,
      })),
    } : null,
    note: deep.note ? { text: deep.note, source: deep.career && deep.career.terms && deep.career.terms[0] ? deep.career.terms[0].href : null, retrieved: deep.career && deep.career.terms && deep.career.terms[0] ? deep.career.terms[0].retrieved_at : null } : null,
  };
}

export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const limitMode = botLimitMode(process.env);
  if (limitMode === "misconfigured") {
    return NextResponse.json(BOT_UNAVAILABLE, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
  if (limitMode === "db") {
    const next = getAuth();
    const session = next ? await next.auth() : null;
    if (!session?.user?.email) {
      const decision = await consumeDbBotLimit({
        ip: await trustedRequestIp(request.headers),
        kind: BOT_DEEP_KIND,
        limit: BOT_DEEP_LIMIT,
      });
      if (!decision.ok) {
        const status = decision.reason === "limit" ? 429 : 503;
        return NextResponse.json(status === 429 ? BOT_DENIED : BOT_UNAVAILABLE, { status, headers: { "Cache-Control": "private, no-store" } });
      }
    }
  }
  if (!entryDeep(slug)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const mode = deepGateMode(process.env);
  if (mode === "misconfigured") {
    return NextResponse.json(unavailableBody(), { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
  let signedIn = false;
  let ipHashes = null;
  let ipKey = null;
  if (mode === "on") {
    const next = getAuth();
    const session = next ? await next.auth() : null;
    signedIn = Boolean(session?.user?.email);
    const ip = await trustedRequestIp(request.headers);
    ipKey = ip ? tasteIpHash(String(process.env.TASTE_COOKIE_SECRET || ""), ip) : null;
    if (ipKey) {
      try {
        ipHashes = await readTasteEntries(ipKey);
      } catch {
        return NextResponse.json(unavailableBody(), { status: 503, headers: { "Cache-Control": "private, no-store" } });
      }
    }
  }
  const decision = gateResult({
    env: process.env,
    signedIn,
    cookie: request.cookies.get(TASTE_COOKIE)?.value || null,
    slug,
    ip: ipKey,
    ipHashes,
  });
  if (decision.status === 503) {
    return NextResponse.json(unavailableBody(), { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
  if (!decision.allow) {
    return NextResponse.json(deniedBody(), { status: 401, headers: { "Cache-Control": "private, no-store" } });
  }
  if (ipKey && decision.ipHashes) {
    try {
      await writeTasteEntries(ipKey, decision.ipHashes, ipHashes || []);
    } catch {
      return NextResponse.json(unavailableBody(), { status: 503, headers: { "Cache-Control": "private, no-store" } });
    }
  }
  const body = deepJson(slug);
  const response = NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
  if (decision.cookie) {
    response.cookies.set(TASTE_COOKIE, decision.cookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: TASTE_COOKIE_MAX_AGE_SECONDS,
    });
  }
  return response;
}
