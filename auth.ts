import NextAuth, { type NextAuthConfig } from "next-auth";
import { AccessDenied } from "@auth/core/errors";
import Resend from "next-auth/providers/resend";
import PostgresAdapter from "@auth/pg-adapter";
import { allowSignInEmail, getPool } from "@/lib/accounts-db.mjs";
import { MAGIC_LINK_MAX_AGE_SECONDS, SESSION_MAX_AGE_SECONDS, authEnabled, emailFrom, newsletterOptIn, signInReady } from "@/lib/auth-account.mjs";

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

type BuiltAuth = ReturnType<typeof NextAuth>;

let cached: BuiltAuth | null = null;

export function getAuth() {
  if (!authEnabled(process.env)) return null;
  if (cached) return cached;
  const pool = getPool();
  if (!pool) return null;
  const providers: NonNullable<NextAuthConfig["providers"]> = [];
  if (signInReady(process.env)) {
    providers.push(Resend({
      apiKey: process.env.AUTH_RESEND_KEY,
      from: emailFrom(process.env),
      maxAge: MAGIC_LINK_MAX_AGE_SECONDS,
      async sendVerificationRequest({ identifier, url, provider, request }) {
        const decision = await allowSignInEmail({ request, email: identifier });
        if (!decision.ok && decision.reason === "unavailable") throw new Error("Sign-in email could not be sent");
        if (!decision.ok) throw new AccessDenied("Sign-in email limit");
        const href = escapeHtml(url);
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${provider.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: provider.from,
            to: identifier,
            subject: "Sign in to Politidex",
            text: "Sign in to Politidex:\n\n" + url + "\n\nIf you did not ask for this email, you can ignore it.",
            html: "<p>Sign in to Politidex.</p><p><a href=\"" + href + "\">Sign in</a></p><p>If you did not ask for this email, you can ignore it.</p>",
          }),
        });
        if (!response.ok) throw new Error("Sign-in email could not be sent");
      },
    }));
  }
  cached = NextAuth({
    adapter: PostgresAdapter(pool),
    secret: process.env.AUTH_SECRET,
    session: { strategy: "database", maxAge: SESSION_MAX_AGE_SECONDS },
    trustHost: true,
    pages: {
      signIn: "/?signin=1",
      verifyRequest: "/?signin=1&sent=1",
      error: "/?signin=1",
    },
    providers,
    callbacks: {
      session({ session, user }) {
        if (session.user) {
          session.user.id = String(user.id);
          const row = user as { newsletter_opt_in?: boolean };
          session.user.newsletterOptIn = newsletterOptIn(row.newsletter_opt_in);
        }
        return session;
      },
    },
  });
  return cached;
}

export async function auth() {
  const next = getAuth();
  if (!next) return null;
  return next.auth();
}
