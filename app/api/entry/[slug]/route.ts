import { NextResponse } from "next/server";
import { TEASER_CACHE_CONTROL } from "@/lib/bot-limit.mjs";
import { teaserFor } from "@/lib/handheld.mjs";

/** Public teaser. Deep records are not included. */
export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const teaser = teaserFor(slug);
  if (!teaser) return NextResponse.json({ error: "not found" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const values = teaser.values;
  return NextResponse.json({
    slug: teaser.slug,
    numberLabel: teaser.numberLabel,
    name: teaser.name,
    chamber: teaser.chamber,
    office: values.office ? values.office.value : null,
    party: values.party ? values.party.value : null,
    state: values.state ? values.state.value : null,
    district: values.district ? values.district.value : null,
    committees: values.committees.map((item: { name: string; role: string }) => ({ name: item.name, role: item.role })),
    terms: values.terms && values.terms.display ? values.terms.display : null,
    receipts: values.receipts && values.receipts.display ? values.receipts.display : null,
  }, { headers: { "Cache-Control": TEASER_CACHE_CONTROL } });
}
