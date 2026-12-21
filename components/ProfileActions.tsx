import { fmtDate } from "@/lib/dates";

type Row = {
  kind?: string;
  text: string;
  href: string;
  retrieved_at: string;
  source_name?: string;
};

export default function ProfileActions({
  notes,
  actions,
}: {
  notes: Row[];
  actions: Row[];
}) {
  if (!notes.length && !actions.length) return null;
  return (
    <section className="lcd profile-section" id="actions" aria-labelledby="actions-heading">
      <h2 id="actions-heading" className="funnel-heading">Actions in office</h2>
      <p className="hint">Official records for this office. These rows are not scores, ranks, or ratings.</p>
      {notes.length ? (
        <ul className="vote-facts">
          {notes.map((note) => (
            <li key={note.kind + note.text} data-role-note={note.kind || "note"}>
              <span data-career-fact="" data-source={note.href} data-retrieved={note.retrieved_at}>
                {note.text}{" "}
                <a className="cite" href={note.href} rel="noopener noreferrer">{note.source_name || "source"}</a>
                {" "}
                <span className="cite">retrieved {fmtDate(note.retrieved_at)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {actions.length ? (
        <ul className="vote-list">
          {actions.map((action) => (
            <li key={action.kind + action.href + action.text} data-role-action={action.kind || "record"}>
              <span data-career-fact="" data-source={action.href} data-retrieved={action.retrieved_at}>
                {action.text}{" "}
                <a className="cite" href={action.href} rel="noopener noreferrer">{action.source_name || "source"}</a>
                {" "}
                <span className="cite">retrieved {fmtDate(action.retrieved_at)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
