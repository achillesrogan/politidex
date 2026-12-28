export const OFFICIALS_REPORT_TITLE: string;
export const OFFICIALS_REPORT_CORRECTIONS: string;
export const OFFICIALS_REPORT_DISCLAIMER: string;

export type OfficialsReportMode = "zip" | "address";

export type OfficialsReportScope = {
  mode: OfficialsReportMode;
  geographyLabel: string;
  districts: string[];
  zip?: string;
};

export type OfficialsReportEntry = {
  name: string;
  role: string;
  office: string;
  party: string | null;
  district: string;
  jurisdiction: string;
  slug: string;
  profilePath: string;
  portrait: string | null;
  initials: string;
  summaryLines: string[];
  sourceUrl: string;
};

export type OfficialsReportSections = {
  federal: OfficialsReportEntry[];
  state: OfficialsReportEntry[];
  local: OfficialsReportEntry[];
  electionOffices?: OfficialsReportEntry[];
  candidates?: OfficialsReportEntry[];
};

export type OfficialsReport = {
  title: string;
  scope: OfficialsReportScope;
  generatedAt: string;
  generatedAtDisplay: string;
  sections: OfficialsReportSections;
  candidateSectionTitle: string;
  coverageNotes: string[];
  disclaimer: string;
  sources: string[];
};

export type OfficialsReportInput = {
  mode?: OfficialsReportMode | string;
  zip?: string;
  stateCode?: string;
  placeName?: string;
  countyName?: string;
  generatedAt?: string | Date;
  split?: boolean;
  sldSplit?: boolean;
  districts?: unknown[];
  sldu?: unknown[];
  sldl?: unknown[];
  counties?: unknown[];
  places?: unknown[];
  roster?: unknown;
  legislators?: unknown;
  localOfficials?: unknown;
  offices?: unknown;
  candidates?: unknown[];
};

export function formatOfficialsReportDate(iso: unknown): string;
export function publicPlaceName(name: unknown): string;
export function reportContainsStreetAddress(report: unknown, address: unknown): boolean;
export function buildOfficialsReport(input?: OfficialsReportInput): OfficialsReport;
