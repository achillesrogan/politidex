export const UNVERIFIED_FACT = "Not yet verified";
export const MISSING_FACT = "No data on file";
export const NOT_APPLICABLE = "Not applicable";

export function missingFactLabel(applicable) {
  return applicable === false ? NOT_APPLICABLE : MISSING_FACT;
}
