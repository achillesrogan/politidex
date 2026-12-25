/** POLITIDEX_ARCHETYPES is reserved for future attorney-reviewed Phase 3 work.
 * Default is off. Phase 1 does not render ideological archetype labels. */
export const ARCHETYPES_FLAG = "POLITIDEX_ARCHETYPES";

export function archetypesEnabled(env) {
  return (env || {})[ARCHETYPES_FLAG] === "1";
}
