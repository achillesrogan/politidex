export const FOLLOWS_FLAG: string;
export function followsEnabled(env: { POLITIDEX_FOLLOWS?: string } | NodeJS.ProcessEnv | null | undefined): boolean;
