import IndexView from "@/components/handheld/IndexView";
import { indexCards } from "@/lib/handheld.mjs";

export const metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams;
  return <IndexView cards={indexCards()} query={String(params.q || "").trim()} />;
}
