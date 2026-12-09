import { readFileSync } from "node:fs";
import path from "node:path";
import HowToRead from "@/components/HowToRead";
import MoneyReading from "@/components/MoneyReading";
import PageHead from "@/components/PageHead";
import PageTrust from "@/components/PageTrust";
import MoneyFlowExplorer from "@/components/moneyflow/MoneyFlowExplorer";
import { moneyFlowAsOf, verifiedMoneyFlowView } from "@/lib/page-as-of.mjs";

export const metadata = { title: "Reported money out" };

function wording() {
  const file = path.join(process.cwd(), "data", "moneyflow", "wording.json");
  return JSON.parse(readFileSync(file, "utf8")) as { fungibility_note: string; cycle: number };
}

function readyCycle() {
  try {
    const manifest = JSON.parse(readFileSync(path.join(process.cwd(), "data", "moneyflow", "pilot", "manifest.json"), "utf8"));
    return verifiedMoneyFlowView(manifest);
  } catch {
    return null;
  }
}

export default function MoneyFlowPage() {
  const words = wording();
  const ready = readyCycle();
  return (
    <div>
      <PageHead
        kicker="Campaign money"
        title="Reported money out"
        dek="Reported disbursements from a committee account for the current FEC cycle. Open a recipient when that account has its own record."
      />
      <PageTrust retrieved={moneyFlowAsOf()} />
      <p className="mb-6 max-w-3xl text-sm leading-relaxed text-[var(--color-muted)]">
        A repeated FEC transaction ID (SUB_ID) counts once. Zero-dollar rows are excluded. Type 42 recount-account disbursements are included. Negative rows are netted.
      </p>
      <HowToRead />
      <MoneyReading />
      {ready ? <MoneyFlowExplorer note={words.fungibility_note} cycle={ready.cycle} /> : null}
    </div>
  );
}
