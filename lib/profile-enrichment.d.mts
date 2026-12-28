export const OFFICE_LEVELS: readonly ["federal", "state", "local"];
export const MILESTONE_CATEGORIES: readonly string[];
export const OFFICIAL_LINK_KINDS: readonly string[];
export const COVERAGE_KEYS: readonly string[];
export const COVERAGE_STATUSES: readonly ["available", "partial", "not_published"];
export const PATH_AND_BACKGROUND_HEADING: string;
export const MILESTONE_CATEGORY_LABELS: Record<string, string>;
export const COVERAGE_LABELS: Record<string, string>;

export type OfficeLevel = "federal" | "state" | "local";
export type CoverageStatus = "available" | "partial" | "not_published";
export type MilestoneCategory = "education" | "career" | "prior_office" | "military_service" | "community" | "milestone";
export type OfficialLinkKind = "official_profile" | "contact" | "biography" | "campaign_finance" | "legislative_record" | "other";

export type OfficeContext = {
  level: OfficeLevel;
  body?: string;
  jurisdiction?: string;
  district_or_place?: string;
};

export type CitedTerm = {
  start_date?: string;
  end_date?: string;
  next_election_year?: string;
  next_election_date?: string;
  source_url: string;
  source_publisher: string | null;
  source_date: string | null;
};

export type CitedCommittee = {
  name: string;
  role?: string;
  source_url: string;
  source_publisher: string | null;
  source_date?: string | null;
};

export type OfficialLink = {
  kind: OfficialLinkKind;
  label: string;
  url: string;
};

export type PortraitMeta = {
  url: string | null;
  src: string | null;
  alt: string;
  initials: string;
  monogram: string;
  source_url?: string;
  source_publisher?: string;
};

export type CoverageIndicator = {
  id: string;
  label: string;
  status: CoverageStatus;
  note: string;
};

export type Milestone = {
  category: MilestoneCategory;
  text: string;
  period?: string;
  source_url: string;
  source_publisher: string | null;
  source_date: string | null;
};

export type OnTheRecord = {
  quote: string;
  context?: string;
  attribution: string;
  source_url: string;
  source_publisher: string | null;
  source_date: string | null;
};

export type Enrichment = {
  office_context: OfficeContext | null;
  term: CitedTerm | null;
  committees: CitedCommittee[];
  official_links: OfficialLink[];
  portrait: PortraitMeta;
  coverage: CoverageIndicator[] | unknown;
};

export type PathAndBackground = {
  milestones: Milestone[];
  on_the_record: OnTheRecord[];
};

export type ProfilePageModel = {
  name: string;
  level: OfficeLevel;
  enrichment: Enrichment & { coverage: CoverageIndicator[] };
  path_and_background: PathAndBackground;
  grouped_milestones: Array<{ category: string; label: string; milestones: Milestone[] }>;
  has_path_and_background: boolean;
};

export function isShortenerHost(host: string): boolean;
export function isSocialHost(host: string): boolean;
export function officialLinkUrl(raw: unknown): string | null;
export function formatDistrictOrPlace(value: unknown, body?: unknown, label?: string): string;
export function isIsoDate(value: unknown): boolean;
export function containsPii(value: unknown): boolean;
export function citedHttpsUrl(raw: unknown): string | null;
export function officialPortraitUrl(raw: unknown): string | null;
export function normalizeOfficeContext(raw: unknown, fallback?: Partial<OfficeContext>): OfficeContext | null;
export function normalizeTerm(raw: unknown): CitedTerm | null;
export function normalizeCommittee(raw: unknown): CitedCommittee | null;
export function normalizeOfficialLink(raw: unknown): OfficialLink | null;
export function normalizePortrait(raw: unknown, name?: unknown): PortraitMeta;
export function normalizeMilestone(raw: unknown): Milestone | null;
export function normalizeOnTheRecord(raw: unknown): OnTheRecord | null;
export function normalizeCoverage(raw: unknown, inferred?: unknown): CoverageIndicator[];
export function normalizeEnrichment(raw: unknown, opts?: { name?: unknown; level?: OfficeLevel; fallbackContext?: Partial<OfficeContext> }): Enrichment;
export function normalizePathAndBackground(raw: unknown): PathAndBackground;
export function groupMilestones(milestones: Milestone[] | null | undefined): Array<{ category: string; label: string; milestones: Milestone[] }>;
export function displayIsoDate(value: unknown): string;
export function citationView(entry: unknown): { href: string; publisher: string | null; date: string | null } | null;
export function officeLevelFor(profile: unknown, extras?: unknown): OfficeLevel;
export function profilePageModel(input?: {
  name?: string | null;
  profile?: any;
  legislator?: any;
  official?: any;
  overlay?: any;
}): ProfilePageModel;
export function validateEnrichmentRecord(record: unknown, options?: { slug?: string }): string[];
export function assertValidEnrichmentRecord(record: unknown, options?: { slug?: string }): true;
export function mergeEnrichmentOverlay(profile: unknown, overlay: unknown): any;
