export function loadEnrichmentDocument(): { schema_version?: number; profiles: Record<string, unknown> };
export function enrichmentOverlayFor(slug: string | null | undefined): any;
export function profileWithEnrichment(slug: string | null | undefined, profile: unknown): any;
