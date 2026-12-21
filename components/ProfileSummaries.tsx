export default function ProfileSummaries({
  bills,
  backers,
  statements,
}: {
  bills?: string | null;
  backers?: string | null;
  statements?: string | null;
}) {
  if (!bills && !backers && !statements) return null;
  return (
    <div className="profile-summaries">
      {bills ? (
        <section className="lcd profile-section" id="bills-summary" aria-labelledby="bills-summary-heading">
          <h2 id="bills-summary-heading">Sponsored bills</h2>
          <p className="profile-summary">{bills}</p>
        </section>
      ) : null}
      {backers ? (
        <section className="lcd profile-section" id="backers-summary" aria-labelledby="backers-summary-heading">
          <h2 id="backers-summary-heading">Organizational backers and lobbying ties</h2>
          <p className="profile-summary">{backers}</p>
        </section>
      ) : null}
      {statements ? (
        <section className="lcd profile-section" id="statements-summary" aria-labelledby="statements-summary-heading">
          <h2 id="statements-summary-heading">Posts and public statements</h2>
          <p className="profile-summary">{statements}</p>
        </section>
      ) : null}
    </div>
  );
}
