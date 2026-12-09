export const FOLLOWS_FLAG = "POLITIDEX_FOLLOWS";

export function followsEnabled(env) {
  return env != null && env[FOLLOWS_FLAG] === "1";
}
