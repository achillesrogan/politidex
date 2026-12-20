import IndexView from "@/components/handheld/IndexView";
import { indexCards } from "@/lib/handheld.mjs";

export const metadata = { title: "Browse" };

export default async function HomePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams;
  return <IndexView cards={indexCards()} query={String(params.q || "").trim()} />;
}
