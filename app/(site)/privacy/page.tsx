import PageHead from "@/components/PageHead";
import ReadingFold from "@/components/ReadingFold";
import { SITE } from "@/lib/site";

export const metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <div className="max-w-3xl">
      <PageHead
        kicker="Policy"
        title="Privacy"
        dek="The public record stays public. An optional account stores only what is needed to sign in and to remember a newsletter choice."
      />
      <div className="prose-news">
        <p>Politidex publishes information about public officials from official public records. An account is optional and is separate from those records. There are no advertising trackers. We do not sell account data.</p>
        <p>An account stores three kinds of information:</p>
        <ul>
          <li>the email address used to sign in;</li>
          <li>a session token, and a verification token for the sign-in link;</li>
          <li>a newsletter preference. It is off unless you turn it on.</li>
        </ul>
        <p>Text size and density are stored in this browser’s localStorage under the name px_display. That value is not a cookie, and it is not sent to the server. You can clear it in the browser.</p>
        <p>This browser stores the slugs of entries opened on this device in localStorage under the name politidex.seen; the list stays on the device and is not sent to the server, and you can clear it by removing this site’s stored data in the browser.</p>
        <p>The account does not store which pages were opened or which entries were saved. A separate browser cookie named px_taste lasts 30 days and is not readable by page scripts. It holds short hashes of up to three entries opened without an account. Those hashes can be matched back to the public list of about 562 politicians, so the cookie is personal data. The accounts database also stores a hash of the network address with the hash of each entry that was opened, for 30 days from that opening. Clearing the cookie does not fully reset that network count. A shared network, such as a campus, shares a larger allowance than three so one address does not block everyone. You can remove the cookie in the browser. Each network row is removed 30 days after that entry was opened. Opening another entry does not change the time on the older rows.</p>
        <p>Resend sends the sign-in email. The link in that email works for 15 minutes. A session expires 30 days after it is created or refreshed. The account stores the time the latest sign-in link was used. Turning the newsletter on stores the time and the wording version you agreed to. Turning it off clears that record. No newsletter is sent yet. A newsletter that is sent later includes a signed unsubscribe link.</p>
        <p>When you ask for a sign-in link, the request’s IP address is used only to limit how often links are sent. The address is taken from the platform client IP. The accounts database stores a hash of that address and a hash of the email address, with the time of the request. It does not store the address or the email in that limit table. Each request deletes limit rows that are at least one hour old. The limit is shared by every server that uses the accounts database. If the IP cannot be read, the request is not counted and the email is not sent. The host also processes ordinary server logs, such as IP address and requested page, to deliver and secure the site.</p>
        <p>The people catalog and a deep record can use a separate request limit. When that limit is in use and the accounts database is configured, the deep-record limit stores a hash of the platform client IP and the time there, not the address itself. The next request deletes those rows once they are at least 10 minutes old. The catalog limit, when it is in use, keeps the same kind of hash in server memory for 10 minutes. It does not set a cookie, so the catalog page can stay cached. A cached copy that never reaches the check does not add a row. A shared network, such as a campus or a carrier address, shares one allowance, so the ceiling is high enough for many people on one address. One busy client on that network can use the allowance. If these request limits are in use, a request with no readable IP is refused. A signed-in account is not counted against the deep-record limit.</p>
        <p>You can delete the account from the account page after confirming. That removes the email address, the sessions, the sign-in links, and the newsletter preference. You can also email <a href={`mailto:${SITE.editorEmail}`}>{SITE.editorEmail}</a>.</p>
        <p>If you email us, we use the message to reply and to handle a correction you report.</p>
        <ReadingFold open id="correction-form" heading={<h2>Correction form</h2>}>
        <p>A correction form, when it is turned on, collects the email address, the page, the statement of what is wrong, a link to a public source, and a Cloudflare Turnstile response. Cloudflare Turnstile is used to tell a person from an automated submission. The accounts database stores the email address, the page, the statement, and the source link until a person reviews them. It also stores a hash of the email address and a hash of the IP address, with the time of the request. The limit is 5 submissions per email address and 20 per IP address in 60 minutes. The IP address itself is not stored in that limit table. The confirmation link works for 24 hours. Nothing submitted is published on its own. If a person accepts it, the public corrections log shows the date, the page, what the record said, what it says now, and the source link. The public log does not show the email address, the IP address, or the Turnstile response. An unpublished submission can be deleted from the private queue, or by emailing editor@politidex.icu. A correction a person has already accepted stays in the public log. If that published entry is later amended or retracted, the original entry stays and a dated follow-up note is added. An accepted entry is removed from the public log only for a legal reason, a privacy reason, or to remove personal information.</p>
        <p>When the correction form is turned on, this browser loads a Cloudflare Turnstile script from challenges.cloudflare.com, and Cloudflare receives the visitor’s IP address. The server also sends that IP address to Cloudflare to check the Turnstile response. Resend sends the confirmation email. The email address and the statement stay on the private row until a person accepts or rejects the submission. They are removed at that moment and are not kept after the review. An unconfirmed submission is deleted 24 hours after it is sent.</p>
        </ReadingFold>
        <p>About the people we cover: the public pages use official public records. We do not publish home addresses, personal contact details, or individual campaign-contributor information.</p>
        <p>Questions: <a href={`mailto:${SITE.editorEmail}`}>{SITE.editorEmail}</a>. Last updated December 1, 2026.</p>
      </div>
    </div>
  );
}
