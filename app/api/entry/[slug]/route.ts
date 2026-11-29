import { NextResponse } from "next/server";
import { entryFor } from "@/lib/handheld.mjs";

/** Public entry fields. Claim ids stay on the server-rendered page and are not included here. */
export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const entry = entryFor(slug);
  if (!entry) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({
    slug: entry.slug,
    numberLabel: entry.numberLabel,
    name: entry.name,
    party: entry.party,
    chamber: entry.chamber,
    bioguide: entry.bioguide,
    memberHref: entry.memberHref,
    category: entry.category,
    region: entry.region,
    committees: (entry.committees as { name: string; role: string }[]).map((item) => ({ name: item.name, role: item.role })),
    stats: (entry.stats as { label: string; display: string | null; raw: number | null; note?: string; applicable?: boolean }[]).map((stat) => ({
      label: stat.label, display: stat.display, raw: stat.raw, note: stat.note || "", applicable: stat.applicable !== false,
    })),
    bills: (entry.bills as { label: string; title: string | null; date: string | null }[]).map((bill) => ({
      label: bill.label, title: bill.title, date: bill.date,
    })),
    givers: (entry.givers as { name: string; amount: number; count: number }[]).map((giver) => ({
      name: giver.name, amount: giver.amount, count: giver.count,
    })),
    note: entry.note,
    total: entry.total,
  });
}
