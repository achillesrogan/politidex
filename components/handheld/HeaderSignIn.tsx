"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { requestLink } from "@/app/(field)/login/actions";
import { signOutAccount } from "@/app/(field)/account/actions";

function noticeFromSearch(search: string) {
  const params = new URLSearchParams(search);
  if (params.get("deleted") === "1") return "The account has been deleted.";
  if (params.get("limited") === "1" || params.get("error") === "AccessDenied") return "Too many sign-in emails were requested. Wait and try again.";
  if (params.get("invalid") === "1") return "Enter an email address.";
  if (params.get("error")) return "The sign-in link could not be sent.";
  if (params.get("sent") === "1") return "Check your email for a sign-in link.";
  return "";
}

function shouldOpen(search: string) {
  const params = new URLSearchParams(search);
  return ["signin", "sent", "invalid", "limited", "error", "deleted"].some((key) => params.has(key));
}

export default function HeaderSignIn() {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    const search = window.location.search;
    setNotice(noticeFromSearch(search));
    if (shouldOpen(search)) setOpen(true);
    let cancel = false;
    Promise.all([
      fetch("/api/auth/session", { credentials: "same-origin" }).then((response) => response.json()).catch(() => ({})),
      fetch("/api/auth/ready", { credentials: "same-origin" }).then((response) => response.json()).catch(() => ({ ready: false })),
    ]).then(([session, status]) => {
      if (cancel) return;
      setEmail(session && session.user && session.user.email ? String(session.user.email) : null);
      setReady(Boolean(status && status.ready));
    });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="header-signin" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="signin-toggle"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {email ? "Account" : "Sign in"}
      </button>
      {open ? (
        <div className="signin-panel" id={panelId} role="dialog" aria-label={email ? "Account" : "Sign in"}>
          {email ? (
            <>
              <p className="lede">{email}</p>
              <p><Link className="console-btn" href="/account">Account settings</Link></p>
              <form action={signOutAccount}>
                <button type="submit" className="console-btn">Sign out</button>
              </form>
            </>
          ) : (
            <>
              <p className="lede">Enter an email address. Politidex sends a link that signs you in. No password is stored.</p>
              {notice ? <p className="note" role="status">{notice}</p> : null}
              {ready ? (
                <form className="auth-form" action={requestLink}>
                  <label htmlFor="header-email">Email</label>
                  <input id="header-email" name="email" type="email" autoComplete="email" required maxLength={254} />
                  <button type="submit">Send sign-in link</button>
                </form>
              ) : <p className="na">Sign-in is not available yet</p>}
              <p className="lede"><Link className="console-btn" href="/terms">Terms</Link> <Link className="console-btn" href="/privacy">Privacy</Link></p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
