import { readFileSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { MONEYFLOW_CACHE, MONEYFLOW_ERROR, moneyflowFixture, moneyflowPublished } from "@/lib/moneyflow-http.mjs";
import { verifiedMoneyFlowView } from "@/lib/page-as-of.mjs";

/** Slim index. Shard files are not imported into the client bundle. */
export function GET(_req: Request) {
  try {
    const fixture = moneyflowFixture();
    const file = path.join(process.cwd(), "data", "moneyflow", "pilot", "manifest.json");
    const manifest = fixture?.manifest ?? JSON.parse(readFileSync(file, "utf8"));
    const purposeFile = path.join(process.cwd(), "data", "moneyflow", "purposes.json");
    const purposeDoc = fixture?.purposes ?? JSON.parse(readFileSync(purposeFile, "utf8"));
    const purposes: Record<string, unknown> = {};
    for (const entry of purposeDoc.committees || []) {
      if (entry && entry.review_status === "approved" && entry.committee_id) purposes[entry.committee_id] = entry;
    }
    const view = moneyflowPublished(manifest) ? verifiedMoneyFlowView(manifest) : null;
    const committees = view ? view.rows.map((row) => ({
      committee_id: row.committee_id,
      name: row.name,
      party: row.party || null,
      official_total_out: row.official_total_out,
      coverage_end: row.coverage_end || null,
      selection_rule: row.selection_rule,
    })) : [];
    return NextResponse.json(
      {
        cycle: view ? view.cycle : null,
        fungibility_note: manifest.fungibility_note,
        committees,
        purposes,
      },
      { headers: { "cache-control": MONEYFLOW_CACHE } },
    );
  } catch {
    return NextResponse.json(MONEYFLOW_ERROR, {
      status: 500,
      headers: { "cache-control": "no-store" },
    });
  }
}
