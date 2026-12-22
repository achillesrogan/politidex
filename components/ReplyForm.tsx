import { submitCorrection } from "@/app/(site)/corrections/actions";
import { SOURCE_LINK_ERROR } from "@/lib/correction-source.mjs";
import { SITE } from "@/lib/site";

export default function ReplyForm({
  ready,
  siteKey,
  notice,
  defaultPage,
}: {
  ready: boolean;
  siteKey?: string;
  notice?: string | null;
  defaultPage?: string;
}) {
  return (
    <form className="reply-form" action={ready ? submitCorrection : undefined} aria-labelledby="reply-title">
      <h2 id="reply-title">Send a correction</h2>
      {notice === "sent" ? <p role="status">Check that email for a confirmation link. Nothing is published until a person accepts it.</p> : null}
      {notice === "unavailable" ? <p role="status">The form could not send that correction.</p> : null}
      {notice === "source" ? <p role="alert">{SOURCE_LINK_ERROR}</p> : null}
      {ready ? null : <p>This form is not open yet. Email <a href={"mailto:" + SITE.correctionsEmail}>{SITE.correctionsEmail}</a>.</p>}
      <fieldset disabled={!ready}>
        <label htmlFor="reply-email">Email</label>
        <input id="reply-email" name="email" type="email" autoComplete="email" required={ready} />
        <label htmlFor="reply-page">Page</label>
        <input id="reply-page" name="page" type="text" required={ready} defaultValue={defaultPage || ""} />
        <label htmlFor="reply-statement">What is wrong</label>
        <textarea id="reply-statement" name="statement" required={ready} rows={5} />
        <label htmlFor="reply-source">Public source link</label>
        <input id="reply-source" name="source_url" type="url" required={ready} aria-describedby="reply-source-help" />
        <p id="reply-source-help">{SOURCE_LINK_ERROR}</p>
        {ready && siteKey ? <div className="cf-turnstile" data-sitekey={siteKey} data-action="reply" /> : null}
        <button className="reply-btn" type="submit">Send</button>
      </fieldset>
      {ready && siteKey ? <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer /> : null}
    </form>
  );
}
