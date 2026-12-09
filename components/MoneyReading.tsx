import { MONEY_READING } from "@/lib/money-reading.mjs";

export default function MoneyReading() {
  return (
    <section className="newspaper-card p-5 mb-6">
      <h2 className="font-display text-2xl font-bold">How to read the money</h2>
      {MONEY_READING.map((line) => <p className="mt-2" key={line}>{line}</p>)}
    </section>
  );
}
