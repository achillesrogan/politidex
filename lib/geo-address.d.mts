export const CENSUS_GEOCODER_SOURCE: string;
export const CENSUS_GEOCODER_SOURCE_URL: string;
export const CENSUS_GEOCODER_ENDPOINT: string;
export const CENSUS_BENCHMARK: string;
export const CENSUS_VINTAGE: string;
export const ADDRESS_LOOKUP_CACHE_CONTROL: string;
export const ADDRESS_MAX_LENGTH: number;
export const ADDRESS_LOOKUP_TIMEOUT_MS: number;
export const ADDRESS_LOOKUP_INVALID: { error: string };
export const ADDRESS_LOOKUP_UNAVAILABLE: { error: string };
export const ADDRESS_LOOKUP_DENIED: { error: string };

export type AddressLookupResult = {
  matched: boolean;
  stateFips: string | null;
  stateCode: string | null;
  congressionalDistrict: string | null;
  stateSenateDistrict: string | null;
  stateHouseDistrict: string | null;
  countyFips: string | null;
  countyName: string | null;
  placeFips: string | null;
  placeName: string | null;
  zip: string | null;
  source: string;
  sourceUrl: string;
};

export function emptyAddressLookup(zip?: unknown): AddressLookupResult;
export function fiveDigitZip(value: unknown): string;
export function extractZipFromText(value: unknown): string;
export function validateAddressInput(value: unknown): { ok: true; address: string } | { ok: false; error: string };
export function censusGeocoderUrl(address: unknown): string;
export function congressionalDistrictLabel(stateCode: unknown, code: unknown): string | null;
export function parseCongressionalDistrictNumber(label: unknown): number | null;
export function parseCensusGeocoderResponse(payload: unknown, fallbackZip?: unknown): AddressLookupResult;
export function addressLookupHeaders(): { "Cache-Control": string; "X-Robots-Tag": string };
export function createAddressLookupLimiter(input?: { windowMs?: number; limit?: number }): {
  allow(key: unknown, now?: number): boolean;
};
