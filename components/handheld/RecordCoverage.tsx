type Section = { id: string; label: string; status: string };

export default function RecordCoverage({ sections }: { sections: Section[] }) {
  return (
    <section className="coverage-meter" aria-labelledby="record-coverage">
      <h2 id="record-coverage">Files on hand</h2>
      <p className="hint">On file means a verified source for this section is stored for this official. Not yet on file means that file is not in the stored record. This is not a score, a rank, or a grade.</p>
      <ul>
        {sections.map((section) => (
          <li key={section.id} className="coverage-row">
            <span>{section.label}</span>
            <span>{section.status}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
