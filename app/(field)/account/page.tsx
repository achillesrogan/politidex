import { connection } from "next/server";
import { redirect } from "next/navigation";
import Shell from "@/components/handheld/Shell";
import { auth } from "@/auth";
import { readNewsletterOptIn } from "@/lib/accounts-db.mjs";
import { accountDestination, newsletterOptIn } from "@/lib/auth-account.mjs";
import { saveNewsletter, signOutAccount } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account" };

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AccountPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const session = await auth();
  const dest = accountDestination(session);
  if (dest) redirect(dest);
  const email = session?.user?.email;
  if (!email) redirect("/login");
  const params = await searchParams;
  const saved = one(params.saved);
  const optedIn = newsletterOptIn(await readNewsletterOptIn(session?.user?.id));
  return (
    <Shell page="index">
      <div className="screens-plain">
        <div className="lcd lcd-index" id="main">
          <p className="kicker">Account</p>
          <h1 className="page-title">Account</h1>
          <p className="lede">{email}</p>
          {saved === "1" ? <p className="note" role="status">Preference saved.</p> : null}
          {saved === "0" ? <p className="note" role="status">The preference could not be saved.</p> : null}
          <form className="auth-form" action={saveNewsletter}>
            <label className="auth-check" htmlFor="newsletter">
              <input id="newsletter" name="newsletter" type="checkbox" defaultChecked={optedIn} />
              Newsletter
            </label>
            <p className="meta">Unchecked until you choose it.</p>
            <button type="submit">Save preference</button>
          </form>
          <form className="auth-form" action={signOutAccount}>
            <button type="submit">Sign out</button>
          </form>
          <div className="auth-lists">
            <section aria-labelledby="saved-heading">
              <h2 id="saved-heading">Saved members</h2>
              <ul className="posts">
                <li className="na">No saved members yet.</li>
              </ul>
            </section>
            <section aria-labelledby="seen-heading">
              <h2 id="seen-heading">Seen entries</h2>
              <ul className="posts">
                <li className="na">No entries seen on this account yet.</li>
              </ul>
            </section>
          </div>
          <p className="lede"><a href="/people">Back to the catalog</a> · <a href="/privacy">Privacy</a></p>
        </div>
      </div>
    </Shell>
  );
}
