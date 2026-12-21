import { fmtDate } from "@/lib/dates";
import { BEFORE_GOVERNMENT_HEADING, PRIOR_ROLES_HEADING } from "@/lib/prior-roles.mjs";

type Role = { text: string; href: string; retrieved_at: string; source_name?: string };

export default function ProfilePriorRoles({ roles }: { roles: Role[] }) {
  if (!roles.length) return null;
  return (
    <section className="lcd profile-section prior-roles" id="prior-roles" aria-labelledby="prior-roles-heading">
      <h2 id="prior-roles-heading" className="funnel-heading">{BEFORE_GOVERNMENT_HEADING}</h2>
      <p className="hint">{PRIOR_ROLES_HEADING} lists only verified primary-source descriptions stored for this official.</p>
      <ul className="posts">
        {roles.map((role) => (
          <li key={role.text} data-career-fact="" data-source={role.href} data-retrieved={role.retrieved_at}>
            {role.text}{" "}
            <a className="cite" href={role.href} rel="noopener noreferrer">{role.source_name || "source"}</a>
            {" "}
            <span className="cite">retrieved {fmtDate(role.retrieved_at)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
