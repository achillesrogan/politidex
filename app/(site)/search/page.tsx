import { redirect } from "next/navigation";

export const metadata = { title: "Search", robots: { index: false, follow: false } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams;
  const q = String(params.q || "").trim();
  redirect(q ? "/?q=" + encodeURIComponent(q) : "/");
}
