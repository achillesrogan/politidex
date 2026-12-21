import { redirect } from "next/navigation";

export const metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = new URLSearchParams();
  next.set("signin", "1");
  for (const key of ["sent", "invalid", "limited", "error", "deleted"]) {
    const value = params[key];
    const text = Array.isArray(value) ? value[0] : value;
    if (text) next.set(key, text);
  }
  redirect("/?" + next.toString());
}
