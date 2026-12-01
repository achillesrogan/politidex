import PageHead from "@/components/PageHead";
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
        <p>The account does not store which pages were opened or which entries were saved.</p>
        <p>Resend sends the sign-in email. The link in that email works for 15 minutes. A session expires 30 days after it is created or refreshed. The account stores the time the latest sign-in link was used. The newsletter preference stays until you change it or the account is deleted.</p>
        <p>When you ask for a sign-in link, the request’s IP address is used only to limit how often links are sent. That address and the email address are kept in memory on that server, with the times of recent requests. The next request removes entries older than one hour. A restart also clears them. They are not written to the accounts database, and the limit is not shared across servers. The host also processes ordinary server logs, such as IP address and requested page, to deliver and secure the site.</p>
        <p>To delete an account, email <a href={`mailto:${SITE.editorEmail}`}>{SITE.editorEmail}</a>. Deletion from the account page is not available yet. A deletion request removes the email address, the newsletter preference, and the session and verification tokens for that account.</p>
        <p>If you email us, we use the message to reply and to handle a correction you report.</p>
        <p>About the people we cover: the public pages use official public records. We do not publish home addresses, personal contact details, or individual campaign-contributor information.</p>
        <p>Questions: <a href={`mailto:${SITE.editorEmail}`}>{SITE.editorEmail}</a>. Last updated December 1, 2026.</p>
      </div>
    </div>
  );
}
