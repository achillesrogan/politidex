import { connection } from "next/server";
import Shell from "@/components/handheld/Shell";
import { signInReady } from "@/lib/auth-account.mjs";
import { requestLink } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const params = await searchParams;
  const ready = signInReady(process.env);
  const limited = one(params.limited) === "1" || one(params.error) === "AccessDenied";
  const invalid = one(params.invalid) === "1";
  const sent = one(params.sent) === "1";
  const failed = Boolean(one(params.error));
  const deleted = one(params.deleted) === "1";
  let notice = "";
  if (deleted) notice = "The account has been deleted.";
  else if (limited) notice = "Too many sign-in emails were requested. Wait and try again.";
  else if (invalid) notice = "Enter an email address.";
  else if (failed) notice = "The sign-in link could not be sent.";
  else if (sent) notice = "Check your email for a sign-in link.";
  return (
    <Shell page="index">
      <div className="screens-plain">
        <div className="lcd lcd-index" id="main" tabIndex={-1}>
          <p className="kicker">Account</p>
          <h1 className="page-title">Sign in</h1>
          <p className="lede">Enter an email address. Politidex sends a link that signs you in. No password is stored.</p>
          {notice ? <p className="note" role="status">{notice}</p> : null}
          {ready ? (
            <form className="auth-form" action={requestLink}>
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
              <button type="submit">Send sign-in link</button>
            </form>
          ) : <p className="na">Sign-in is not available yet</p>}
          <p className="lede"><a className="console-btn" href="/people">Back to the catalog</a> <a className="console-btn" href="/terms">Terms</a> <a className="console-btn" href="/privacy">Privacy</a></p>
        </div>
      </div>
    </Shell>
  );
}
