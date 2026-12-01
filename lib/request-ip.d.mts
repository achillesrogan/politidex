export function trustedIpFromHeaders(headers: { get(name: string): string | null } | Record<string, string | undefined> | null | undefined): string | null;
export function trustedRequestIp(headers: { get(name: string): string | null } | null | undefined): Promise<string | null>;
