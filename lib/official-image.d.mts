export const EXECUTIVE_IMAGE_HOSTS: string[];
export const STATE_IMAGE_HOSTS: string[];
export const LOCAL_IMAGE_HOSTS: string[];
export function officialImageUrl(url: string): boolean;
export function congressImageUrl(url: string): boolean;
export function localPortraitPath(url: string): boolean;
export function verifiedPortraitSrc(portrait: unknown): string | null;
export function officialInitials(name: unknown): string;
