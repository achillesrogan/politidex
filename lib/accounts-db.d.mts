export function getPool(): import("pg").Pool | null;
export function readNewsletterOptIn(userId: string | number | null | undefined): Promise<boolean>;
export function writeNewsletterOptIn(userId: string | number, optIn: boolean): Promise<boolean>;
