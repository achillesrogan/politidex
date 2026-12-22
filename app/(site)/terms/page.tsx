import PageHead from "@/components/PageHead";
import ReadingFold from "@/components/ReadingFold";
import { SITE } from "@/lib/site";

export const metadata = { title: "Terms" };

export default function Terms() {
  return (
    <div className="max-w-3xl">
      <PageHead
        kicker="Policy"
        title="Terms of use"
        dek="Plain words about what this site is, how to use it, and what it does not do."
      />
      <div className="prose-news">
        <p>These words are a draft and may change. Last updated December 1, 2026.</p>

        <ReadingFold open heading={<h2 id="what-this-site-is">What this site is</h2>}>
        <p>Politidex is free to read. It is an informational record built from official public records. It is not a paid product. It does not sell access, and it does not run advertising. Reading a page does not require an account.</p>
        </ReadingFold>

        <ReadingFold heading={<h2 id="not-advice-and-not-an-endorsement">Not advice, and not an endorsement</h2>}>
        <p>Nothing on this site is legal, financial, medical, or voting advice. A page about a public official is not an endorsement and not an opposition. Politidex is not affiliated with any campaign, political party, or government body.</p>
        </ReadingFold>

        <ReadingFold heading={<h2 id="sources-and-corrections">Sources and corrections</h2>}>
        <p>Facts on the site are meant to restate public records and to link to them. Official records can be late, incomplete, or later amended. Check the linked source. To report an error, email <a href={`mailto:${SITE.correctionsEmail}`}>{SITE.correctionsEmail}</a> with the page link and a public record that shows the correction. Dated corrections are listed on the <a href="/corrections">corrections page</a>. Editorial questions go to <a href={`mailto:${SITE.editorEmail}`}>{SITE.editorEmail}</a>.</p>
        <p>Correction and right-of-reply submissions are reviewed by a person. Nothing is published automatically. Politidex may decline a submission or edit it before it is logged.</p>
        </ReadingFold>

        <ReadingFold heading={<h2 id="acceptable-use">Acceptable use</h2>}>
        <p>You may read the pages in a browser. Do not scrape the site, and do not collect it in bulk with an automated tool. The pages the site itself loads in order to draw a screen are ordinary use. When request limits are turned on, too many requests from one network address are refused. The response says too many requests. Those limits are off unless the site operator turns them on. How an account and a browser cookie are handled is on the <a href="/privacy">privacy page</a>.</p>
        </ReadingFold>

        <ReadingFold heading={<h2 id="accounts">Accounts</h2>}>
        <p>An account is optional. It stores the email address you use to sign in. No password is stored. The sign-in link works for 15 minutes. A session lasts 30 days after it is created or refreshed. The newsletter choice is off unless you turn it on. You can delete the account from the account page after you confirm. Sign-in is not offered when the site is not configured to send mail. When the deep-record gate is turned on, opening more than three deep records can ask you to sign in. Clearing the browser cookie can allow more deep records until the network allowance is used. It does not erase that network count. The public teaser pages do not require an account.</p>
        </ReadingFold>

        <ReadingFold heading={<h2 id="code-and-compilations">Code and compilations</h2>}>
        <p>The source code is released under the GNU AGPL-3.0 or any later version. Original compilations may be reused under CC BY 4.0 with attribution to Politidex, where the underlying sources allow. Individual contributor information from FEC reports may not be used for soliciting contributions or for commercial purposes (52 U.S.C. § 30111(a)(4)).</p>
        </ReadingFold>

        <ReadingFold heading={<h2 id="if-something-is-wrong-or-missing">If something is wrong or missing</h2>}>
        <p>The site is offered as it is. It may be wrong, incomplete, or unavailable. To the extent the law allows, the people who maintain Politidex are not responsible for decisions you make from what you read here. Check the linked official source. These sentences are plain language for readers. They are not a lawyer’s contract.</p>
        </ReadingFold>
      </div>
    </div>
  );
}
