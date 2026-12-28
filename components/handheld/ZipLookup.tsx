"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ADDRESS_NEED_ZIP_NOTE,
  ADDRESS_PRIVACY_NOTE,
  ADDRESS_ZIP_FALLBACK_NOTE,
  SEARCH_PLACEHOLDER,
  ZIP_STORAGE_KEY,
  classifySearchInput,
  takePendingMainSearch,
  districtLabel,
  extractZipFromText,
  federalOfficialsForZip,
  lookupByResolvedAddress,
  lookupZip,
  localPilotPlaces,
  localSectionHeading,
  matchCandidates,
  matchLocalJurisdictions,
  matchRoster,
  matchStateLegislator,
  normalizeZip,
  officeFor,
  officialInitials,
  shouldFinishPendingLookup,
  sldLabel,
  texasDistricts,
  vacantStateSeat,
  verifiedPortraitSrc,
  zipToKeepAfterLoad,
} from "@/lib/geo-lookup.mjs";
import { buildOfficialsReport } from "@/lib/officials-report.mjs";
import OfficialsReportDialog from "./OfficialsReport";

type PortraitThumb = { src: string } | null;
type District = { state: string; district: number; share?: number; label?: string; chamber?: string };
type StateLegislator = { slug: string; name: string; chamber: string; district: number; party?: string | null; portrait?: PortraitThumb };
type LocalOfficial = { slug: string; name: string; office: string; jurisdiction?: string; scope?: string; fips?: string; county_fips?: string; place_fips?: string; portrait?: PortraitThumb };
type LocalOfficeLink = { office: string; url: string };
type MatchedJurisdiction = {
  fips: string;
  kind: string;
  name: string;
  slug?: string;
  land_share?: number;
  lookup_url?: string;
  lookup_label?: string;
  lookup_heading?: string;
  split_note?: string;
  offices: LocalOfficeLink[];
  list_class: string;
  officials: LocalOfficial[];
};
type GeoShare = { fips: string; name: string; land_share?: number };
type Member = { slug: string; name: string; chamber: string; state: string; district: number | null; party: string | null; portrait?: PortraitThumb };
type Candidate = {
  slug: string;
  name: string;
  office: string;
  state: string | null;
  district: number | null;
  election_year: number;
  party: string | null;
  incumbent_slug?: string | null;
  filing_label?: string;
  portrait?: PortraitThumb;
};

type Store = {
  query: string;
  zip: string;
  status: string;
  districts: District[];
  split: boolean;
  roster: { members: Member[] };
  candidates: Candidate[];
  offices: any;
  ready: boolean;
  missing: boolean;
  zipDoc: any;
  lookedUp: boolean;
  lookupKind: "" | "zip" | "address" | "zip-fallback";
  sldu: District[];
  sldl: District[];
  sldSplit: boolean;
  legislators: { legislators: StateLegislator[]; vacant?: { sldu?: number[]; sldl?: number[] } };
  counties: GeoShare[];
  places: GeoShare[];
  localOfficials: { officials: LocalOfficial[]; present?: boolean; jurisdictions?: Record<string, unknown>; pilot?: string };
};

const initial: Store = {
  query: "",
  zip: "",
  status: "Enter an official name, 5-digit ZIP, or street address.",
  districts: [],
  split: false,
  roster: { members: [] },
  candidates: [],
  offices: null,
  ready: false,
  missing: false,
  zipDoc: null,
  lookedUp: false,
  lookupKind: "",
  sldu: [],
  sldl: [],
  sldSplit: false,
  legislators: { legislators: [], vacant: { sldu: [], sldl: [] } },
  counties: [],
  places: [],
  localOfficials: { officials: [], present: false, jurisdictions: {} },
};

let store: Store = { ...initial };
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function setStore(patch: Partial<Store>) {
  store = { ...store, ...patch };
  emit();
}

function useZipStore() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const listener = () => setTick((value) => value + 1);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  return store;
}

let loadStarted = false;
let userEdited = false;
let pendingLookup = false;
let seededQuery = "";

function readGeoJson(url: string, fallback: unknown) {
  return fetch(url).then(async (res) => {
    if (!res.ok) return fallback;
    try { return await res.json(); } catch { return fallback; }
  }).catch(() => fallback);
}

function markEdited() {
  userEdited = true;
}

function finishLoad(docs: {
  zipDoc: any;
  officeDoc: any;
  candDoc: any;
  rosterDoc: any;
  stateDoc: any;
  localDoc: any;
}) {
  const { zipDoc, officeDoc, candDoc, rosterDoc, stateDoc, localDoc } = docs;
  let saved = "";
  try { saved = localStorage.getItem(ZIP_STORAGE_KEY) || ""; } catch { /* private mode */ }
  const zip = zipToKeepAfterLoad({ currentZip: store.zip, userEdited, savedZip: saved });
  const query = userEdited ? store.query : (store.query || seededQuery || zip);
  setStore({
    zipDoc,
    offices: officeDoc,
    candidates: candDoc.candidates || [],
    roster: rosterDoc || { members: [] },
    legislators: stateDoc || { legislators: [], vacant: { sldu: [], sldl: [] } },
    localOfficials: localDoc || { officials: [], present: false, jurisdictions: {} },
    missing: !zipDoc || zipDoc.present === false,
    ready: true,
    zip,
    query,
  });
  if (shouldFinishPendingLookup({ pending: pendingLookup, ready: true })) {
    pendingLookup = false;
    runSearch(store.query || store.zip);
  }
}

function ensureLoaded() {
  if (loadStarted) return;
  loadStarted = true;
  Promise.all([
    readGeoJson("/api/geo/zip-districts", { present: false, zips: {} }),
    readGeoJson("/api/geo/election-offices", { present: false, offices: {} }),
    readGeoJson("/api/geo/candidates", { present: false, candidates: [] }),
    readGeoJson("/api/geo/roster", { members: [] }),
    readGeoJson("/api/geo/state-legislators", { present: false, legislators: [], vacant: { sldu: [], sldl: [] } }),
    readGeoJson("/api/geo/local-officials", { present: false, officials: [], jurisdictions: {} }),
  ]).then(([zipDoc, officeDoc, candDoc, rosterDoc, stateDoc, localDoc]) => {
    finishLoad({ zipDoc, officeDoc, candDoc, rosterDoc, stateDoc, localDoc });
  }).catch(() => {
    finishLoad({
      zipDoc: { present: false, zips: {} },
      officeDoc: { present: false, offices: {} },
      candDoc: { present: false, candidates: [] },
      rosterDoc: { members: [] },
      stateDoc: { present: false, legislators: [], vacant: { sldu: [], sldl: [] } },
      localDoc: { present: false, officials: [], jurisdictions: {} },
    });
  });
}

function clearResults(query = "") {
  setStore({
    query,
    zip: "",
    districts: [],
    sldu: [],
    sldl: [],
    sldSplit: false,
    split: false,
    counties: [],
    places: [],
    lookedUp: false,
    lookupKind: "",
    status: "Enter an official name, 5-digit ZIP, or street address.",
  });
}

function applyZipHit(code: string, statusPrefix = "") {
  try { localStorage.setItem(ZIP_STORAGE_KEY, code); } catch { /* private mode */ }
  if (store.missing) {
    setStore({ query: store.query || code, zip: code, districts: [], sldu: [], sldl: [], sldSplit: false, split: false, counties: [], places: [], lookedUp: true, lookupKind: statusPrefix ? "zip-fallback" : "zip", status: (statusPrefix ? statusPrefix + " " : "") + "District lookup files are not in this checkout." });
    return;
  }
  const hit = lookupZip(store.zipDoc, code);
  if (!hit) {
    setStore({ query: store.query || code, zip: code, districts: [], sldu: [], sldl: [], sldSplit: false, split: false, counties: [], places: [], lookedUp: true, lookupKind: statusPrefix ? "zip-fallback" : "zip", status: (statusPrefix ? statusPrefix + " " : "") + "No Census ZCTA match for that ZIP in the stored relationship file." });
    return;
  }
  const texas = texasDistricts(hit);
  const local = localPilotPlaces(hit);
  const zipStatus = hit.split
    ? "This ZIP overlaps more than one congressional district. Every overlapping district is listed. Confirm a residence with the official election office. A 5-digit ZIP stays in this browser."
    : "Matched from the Census ZCTA-to-district relationship file. Confirm with the official election office. A 5-digit ZIP stays in this browser.";
  setStore({
    query: store.query || code,
    zip: code,
    districts: hit.districts || [],
    sldu: texas.sldu,
    sldl: texas.sldl,
    sldSplit: Boolean(hit.sldu_split || hit.sldl_split),
    counties: local.counties,
    places: local.places,
    split: Boolean(hit.split),
    lookedUp: true,
    lookupKind: statusPrefix ? "zip-fallback" : "zip",
    status: statusPrefix ? statusPrefix + " " + zipStatus : zipStatus,
  });
}

function runLookup(value: string) {
  markEdited();
  const code = normalizeZip(value);
  if (!store.ready) {
    pendingLookup = true;
    ensureLoaded();
    setStore({ query: value, zip: code || value, lookedUp: true, lookupKind: "zip", status: "Loading district files…" });
    return;
  }
  pendingLookup = false;
  if (!code) {
    setStore({ query: value, zip: value, districts: [], sldu: [], sldl: [], sldSplit: false, split: false, counties: [], places: [], lookedUp: true, lookupKind: "zip", status: "Enter a 5-digit ZIP. The lookup stays in this browser." });
    return;
  }
  setStore({ query: store.query || code, zip: code });
  applyZipHit(code);
}

async function runAddressLookup(address: string) {
  markEdited();
  const fallbackZip = extractZipFromText(address);
  if (!store.ready) {
    pendingLookup = true;
    ensureLoaded();
    setStore({ query: address, zip: fallbackZip, lookedUp: true, lookupKind: "address", status: "Loading district files…" });
    return;
  }
  pendingLookup = false;
  setStore({
    query: address,
    zip: fallbackZip,
    lookedUp: true,
    lookupKind: "address",
    districts: [],
    sldu: [],
    sldl: [],
    sldSplit: false,
    split: false,
    counties: [],
    places: [],
    status: "Looking up districts…",
  });
  try {
    const response = await fetch("/api/geo/address-lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ address }),
      cache: "no-store",
    });
    let payload: any = null;
    try { payload = await response.json(); } catch { payload = null; }
    if (response.ok && payload && payload.matched) {
      const narrowed = lookupByResolvedAddress(payload, {
        roster: store.roster,
        localOfficials: store.localOfficials,
        offices: store.offices,
        candidates: store.candidates,
      });
      setStore({
        query: address,
        zip: payload.zip || fallbackZip || "",
        districts: narrowed.districts,
        sldu: narrowed.sldu,
        sldl: narrowed.sldl,
        sldSplit: false,
        counties: narrowed.counties,
        places: narrowed.places,
        split: false,
        lookedUp: true,
        lookupKind: "address",
        status: "Matched to the congressional, state legislative, county, and place geographies for this residence.",
      });
      return;
    }
  } catch { /* fall through to ZIP fallback without echoing the address */ }
  if (fallbackZip) {
    applyZipHit(fallbackZip, ADDRESS_ZIP_FALLBACK_NOTE);
    return;
  }
  setStore({
    query: address,
    zip: "",
    districts: [],
    sldu: [],
    sldl: [],
    sldSplit: false,
    split: false,
    counties: [],
    places: [],
    lookedUp: true,
    lookupKind: "address",
    status: ADDRESS_NEED_ZIP_NOTE,
  });
}

function runSearch(value: string) {
  const classified = classifySearchInput(value);
  if (classified.kind === "zip") {
    runLookup(classified.zip);
    return;
  }
  if (classified.kind === "address") {
    void runAddressLookup(classified.address);
    return;
  }
  markEdited();
  setStore({ query: value, lookedUp: false, lookupKind: "", districts: [], sldu: [], sldl: [], counties: [], places: [], status: "Enter an official name, 5-digit ZIP, or street address." });
}

export default function ZipLookup({ fieldsOnly = false, resultsOnly = false, initialQuery = "" }: { fieldsOnly?: boolean; resultsOnly?: boolean; initialQuery?: string }) {
  const state = useZipStore();
  useEffect(() => { ensureLoaded(); }, []);
  useEffect(() => {
    if (!fieldsOnly) return;
    const consumePending = () => {
      const pending = takePendingMainSearch();
      if (!pending) return false;
      markEdited();
      setStore({ query: pending });
      runSearch(pending);
      return true;
    };
    if (!consumePending()) {
      const seed = String(initialQuery || "").trim();
      if (seed && !userEdited && !store.query) setStore({ query: seed });
    }
    window.addEventListener("politidex:main-search", consumePending);
    return () => window.removeEventListener("politidex:main-search", consumePending);
  }, [fieldsOnly, initialQuery]);
  if (fieldsOnly) {
    const seed = String(initialQuery || "").trim();
    if (seed) seededQuery = seed;
  }

  if (fieldsOnly) {
    return (
      <form
        className="filter-group filter-name zip-lookup-controls main-search"
        id="zip-lookup-fields"
        autoComplete="off"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const input = event.currentTarget.querySelector<HTMLInputElement>("#name-filter");
          runSearch(input?.value || state.query || initialQuery);
        }}
      >
        <label htmlFor="name-filter">Search</label>
        <div className="zip-lookup-row">
          <input
            id="name-filter"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            maxLength={200}
            value={state.query || initialQuery}
            placeholder={SEARCH_PLACEHOLDER}
            aria-describedby="main-search-hint"
            onChange={(event) => {
              markEdited();
              const next = event.target.value;
              const classified = classifySearchInput(next);
              setStore({ query: next, zip: classified.kind === "zip" ? classified.zip : store.zip });
            }}
          />
          <button type="submit" className="chip" id="zip-lookup-go">Search</button>
        </div>
        <p className="hint" id="main-search-hint">Official name, 5-digit ZIP, or street address. A ZIP stays in this browser. A street address is sent only to the U.S. Census Bureau Geocoder and is never stored or logged by Politidex.</p>
        {!state.ready ? <p className="hint" id="zip-lookup-loading" role="status">Loading district files…</p> : null}
      </form>
    );
  }

  if (!resultsOnly && !fieldsOnly) {
    return null;
  }

  if (!state.lookedUp) return null;

  return <ZipLookupResults state={state} />;
}

function ZipLookupResults({ state }: { state: Store }) {
  const scrolledFor = useRef("");
  const reportButtonRef = useRef<HTMLButtonElement>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportStamp, setReportStamp] = useState("");
  useEffect(() => { setReportOpen(false); }, [state.lookupKind, state.zip, state.status]);
  useEffect(() => {
    if (!state.lookedUp) return;
    const key = [state.lookupKind, state.zip, state.ready ? "ready" : "loading", state.status, state.districts.length].join("|");
    if (scrolledFor.current === key) return;
    const node = document.getElementById("zip-lookup");
    if (!node) return;
    scrolledFor.current = key;
    const rect = node.getBoundingClientRect();
    const viewBottom = window.innerHeight - 72;
    if (rect.top >= 0 && rect.bottom <= viewBottom && rect.top < viewBottom) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
  }, [state.lookedUp, state.ready, state.zip, state.status, state.districts.length]);

  const states = [...new Set(state.districts.map((row) => row.state))];
  const matchedCandidates = matchCandidates({ candidates: state.candidates }, state.districts);
  const texasOffice = officeFor(state.offices, "TX");
  const showTexas = state.sldu.length + state.sldl.length > 0;
  const showState = showTexas || states.includes("TX");
  const matchedLocal = matchLocalJurisdictions(
    { counties: state.counties, places: state.places },
    state.localOfficials,
    state.offices,
  ) as MatchedJurisdiction[];
  const showLocal = matchedLocal.length > 0;
  const federal = federalOfficialsForZip(state.roster, state.districts);
  const showFederal = state.districts.length > 0;
  const reportMode = state.lookupKind === "address" ? "address" : "zip";
  const report = (showFederal || showState || showLocal) ? buildOfficialsReport({
    mode: reportMode,
    zip: state.zip,
    split: state.split,
    sldSplit: state.sldSplit,
    districts: state.districts,
    sldu: state.sldu,
    sldl: state.sldl,
    counties: state.counties,
    places: state.places,
    roster: state.roster,
    legislators: state.legislators,
    localOfficials: state.localOfficials,
    offices: state.offices,
    candidates: state.candidates,
    stateCode: (state.districts[0] && state.districts[0].state) || "",
    placeName: (state.places[0] && state.places[0].name) || "",
    countyName: (state.counties[0] && state.counties[0].name) || "",
    generatedAt: reportStamp || undefined,
  }) : null;

  return (
    <section className="zip-lookup" id="zip-lookup" aria-labelledby="zip-lookup-heading">
      <h2 id="zip-lookup-heading">{state.lookupKind === "address" ? "Address lookup" : "ZIP lookup"}</h2>
      {state.lookupKind === "address" ? (
        <p className="hint" id="address-privacy-note">{ADDRESS_PRIVACY_NOTE}</p>
      ) : (
        <p className="hint">The 5-digit ZIP stays in this browser. It is not placed in the page URL, a query string, or a server lookup. Optional: this device can remember the last ZIP in localStorage.</p>
      )}
      {state.lookupKind === "zip-fallback" ? <p className="hint" id="address-zip-fallback">{ADDRESS_ZIP_FALLBACK_NOTE}</p> : null}
      <p className="hint zip-status-banner" id="zip-lookup-status" role="status">{state.ready ? state.status : "Loading district files…"}</p>
      <p className="zip-lookup-row">
        {report ? (
          <button
            type="button"
            className="chip"
            id="officials-report-open"
            ref={reportButtonRef}
            onClick={() => {
              setReportStamp(new Date().toISOString());
              setReportOpen(true);
            }}
          >
            My Elected Officials Report
          </button>
        ) : null}
        <button type="button" className="chip" id="zip-lookup-clear" onClick={() => { setReportOpen(false); clearResults(""); }}>Clear lookup</button>
      </p>
      {reportOpen && report ? (
        <OfficialsReportDialog
          report={report}
          onClose={() => {
            setReportOpen(false);
            reportButtonRef.current?.focus();
          }}
        />
      ) : null}
      {showFederal || showState || showLocal ? (
        <div id="zip-lookup-results">
          {showFederal ? (
            <section className="zip-level" id="zip-federal" aria-labelledby="zip-federal-heading">
              <h3 id="zip-federal-heading">Federal</h3>
              {state.split ? <p className="zip-split-note">Split ZIP: more than one congressional district overlaps this Census ZCTA.</p> : null}
              <ul className="zip-district-list">
                {state.districts.map((district) => {
                  const matched = matchRoster(state.roster, district);
                  return (
                    <li key={district.state + "-" + district.district}>
                      <p>
                        <strong>{districtLabel(district)}</strong>
                        {district.share != null ? " · overlap share " + Math.round(district.share * 100) + "%" : ""}
                      </p>
                      {!matched.house.length ? <p className="na">Current representative is not in this checkout.</p> : null}
                      {!matched.senate.length ? <p className="na">Current senators are not in this checkout.</p> : null}
                    </li>
                  );
                })}
              </ul>
              {federal.senate.length || federal.house.length ? (
                <ul className="zip-card-grid" aria-label="Federal officials">
                  {federal.senate.map((member) => (
                    <li key={"senate-" + member.slug}>
                      <ZipOfficialCard
                        href={"/p/" + member.slug}
                        name={member.name}
                        office={"U.S. Senator · " + member.state}
                        party={member.party}
                        level="Federal"
                        portrait={member.portrait}
                      />
                    </li>
                  ))}
                  {federal.house.map((member) => {
                    const district = member.matched_district || {};
                    return (
                      <li key={"house-" + member.slug + "-" + districtLabel(district)}>
                        <ZipOfficialCard
                          href={"/p/" + member.slug}
                          name={member.name}
                          office={"U.S. Representative · " + districtLabel(district) + (district.share != null ? " · overlap share " + Math.round(district.share * 100) + "%" : "")}
                          party={member.party}
                          level="Federal"
                          portrait={member.portrait}
                        />
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {states.map((code) => {
                const office = officeFor(state.offices, code);
                if (!office) return null;
                return (
                  <p key={"federal-office-" + code}>
                    Official election office: <a href={office.address_lookup_url} rel="noopener noreferrer">{office.office}</a>
                    {" · "}
                    <a href={office.vote_gov_url} rel="noopener noreferrer">Vote.gov</a>
                  </p>
                );
              })}
              {states.length ? (
                <p className="hint">
                  Voting information: {states.map((code) => {
                    const office = officeFor(state.offices, code);
                    if (!office) return null;
                    return (
                      <span key={code}>
                        <a href={office.election_url} rel="noopener noreferrer">{office.name} election office</a>
                        {" · "}
                      </span>
                    );
                  })}
                  <a href="https://vote.gov/" rel="noopener noreferrer">https://vote.gov/</a>
                </p>
              ) : null}
              <div id="zip-candidate-results">
                <h4>2027 and 2028 federal FEC filings</h4>
                <p className="hint">These rows are FEC candidate-master filings for the matched state or district. A filing is not certified ballot access.</p>
                {matchedCandidates.length ? (
                  <ul className="zip-card-grid" aria-label="Federal candidate filings">
                    {matchedCandidates.map((row) => (
                      <li key={row.slug + row.election_year}>
                        <ZipOfficialCard
                          href={"/p/" + (row.incumbent_slug || row.slug)}
                          name={row.name}
                          office={[row.election_year + " " + row.office, row.state && row.district ? row.state + "-" + row.district : row.state, "FEC filing, not certified ballot access"].filter(Boolean).join(" · ")}
                          party={row.party}
                          level="Federal"
                          portrait={row.portrait}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="na">No 2027 or 2028 FEC filings for this state or district are in this checkout.</p>
                )}
              </div>
            </section>
          ) : null}
          {showState ? (
            <section className="zip-level" id="zip-state-legislature" aria-labelledby="zip-state-heading">
              <h3 id="zip-state-heading">State</h3>
              {showTexas ? (
                <>
                  <h4>State Legislature (Texas Pilot)</h4>
                  <p className="hint">{state.lookupKind === "address" ? "Texas Senate and Texas House districts are narrowed from the U.S. Census Bureau Geocoder. Confirm a residence with Who Represents Me." : "Texas Senate (sldu) and Texas House (sldl) districts come from the Census ZCTA relationship files. Split ZIPs list every overlapping district with land-area share. Confirm a residence with Who Represents Me. A 5-digit ZIP stays in this browser."}</p>
                  {state.sldSplit ? (
                    <p className="zip-split-note">Split ZIP: more than one Texas legislative district overlaps this Census ZCTA.</p>
                  ) : null}
                  {state.sldu.length ? (
                    <ul className="zip-sldu-list zip-card-grid" aria-label="Texas Senate officials">
                      {state.sldu.map((district) => {
                        const member = matchStateLegislator(state.legislators, "sldu", district.district);
                        const vacant = vacantStateSeat(state.legislators, "sldu", district.district);
                        const label = sldLabel(district, "sldu");
                        return (
                          <li key={"sldu-" + district.district}>
                            <p>
                              <strong>Texas Senate {label}</strong>
                              {district.share != null ? " · overlap share " + Math.round(district.share * 100) + "%" : ""}
                            </p>
                            {member ? (
                              <ZipOfficialCard
                                href={"/p/" + member.slug}
                                name={member.name}
                                office="Texas Senate"
                                party={member.party}
                                level="State"
                                portrait={member.portrait}
                              />
                            ) : (
                              <p className="na">{vacant ? "The official Senate roster lists this seat as vacant." : "Current state senator is not in this checkout."}</p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                  {state.sldl.length ? (
                    <ul className="zip-sldl-list zip-card-grid" aria-label="Texas House officials">
                      {state.sldl.map((district) => {
                        const member = matchStateLegislator(state.legislators, "sldl", district.district);
                        const vacant = vacantStateSeat(state.legislators, "sldl", district.district);
                        const label = sldLabel(district, "sldl");
                        return (
                          <li key={"sldl-" + district.district}>
                            <p>
                              <strong>Texas House {label}</strong>
                              {district.share != null ? " · overlap share " + Math.round(district.share * 100) + "%" : ""}
                            </p>
                            {member ? (
                              <ZipOfficialCard
                                href={"/p/" + member.slug}
                                name={member.name}
                                office="Texas House"
                                party={member.party}
                                level="State"
                                portrait={member.portrait}
                              />
                            ) : (
                              <p className="na">{vacant ? "The official House roster lists this seat as vacant." : "Current state representative is not in this checkout."}</p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                  <p>
                    Official district lookup: <a href="https://wrm.capitol.texas.gov/" rel="noopener noreferrer">Who Represents Me? (wrm.capitol.texas.gov)</a>
                  </p>
                  {texasOffice ? (
                    <p>
                      Texas statewide candidate filings: <a href={texasOffice.statewide_candidates_url || texasOffice.election_url} rel="noopener noreferrer">Texas Secretary of State</a>
                      {" · "}
                      Voter registration: <a href={texasOffice.voter_registration_url || "https://www.votetexas.gov/register-to-vote/index.html"} rel="noopener noreferrer">VoteTexas.gov</a>
                    </p>
                  ) : (
                    <p>
                      Texas statewide candidate filings: <a href="https://www.sos.texas.gov/elections/find-current-election-information" rel="noopener noreferrer">Texas Secretary of State</a>
                      {" · "}
                      Voter registration: <a href="https://www.votetexas.gov/register-to-vote/index.html" rel="noopener noreferrer">VoteTexas.gov</a>
                    </p>
                  )}
                </>
              ) : (
                <p className="hint">Texas state legislative districts are not in this checkout. Use the official <a href="https://wrm.capitol.texas.gov/" rel="noopener noreferrer">Who Represents Me?</a> lookup.</p>
              )}
            </section>
          ) : null}
          {showLocal ? (
            <section className="zip-level" id="zip-local-officials" aria-labelledby="zip-local-heading">
              <h3 id="zip-local-heading">Local</h3>
              <h4>{localSectionHeading(state.localOfficials)}</h4>
              <p className="hint">{state.lookupKind === "address" ? "County and incorporated place come from the U.S. Census Bureau Geocoder. Confirm a residence with the official lookup for each matched jurisdiction." : "County and place overlap comes from the Census 2020 ZCTA relationship files. ZIP codes do not map 1:1 to local precincts or council districts. Confirm a residence with the official lookup for each matched jurisdiction. A 5-digit ZIP stays in this browser."}</p>
              {matchedLocal.map((jurisdiction) => (
                <div key={jurisdiction.fips} className="zip-local-jurisdiction" data-fips={jurisdiction.fips}>
                  <p className="zip-jurisdiction-label">
                    <span className="zip-jurisdiction-badge">{jurisdiction.kind === "place" ? "City" : "County"}</span>
                    {" "}
                    {jurisdiction.kind === "place" ? "Place" : "County"}: {jurisdiction.name}
                    {jurisdiction.land_share != null ? " · overlap share " + Math.round(jurisdiction.land_share * 100) + "%" : ""}
                  </p>
                  {state.lookupKind === "address" ? null : jurisdiction.split_note ? <p className="zip-split-note">{jurisdiction.split_note}</p> : (
                    <p className="zip-split-note">Split jurisdiction: a ZIP can overlap more than one local district or precinct. Every listed official is shown until an official address lookup confirms the district.</p>
                  )}
                  {jurisdiction.officials.length ? (
                    <ul className={jurisdiction.list_class + " zip-card-grid"} aria-label={jurisdiction.name + " officials"}>
                      {jurisdiction.officials.map((official) => (
                        <li key={official.slug}>
                          <ZipOfficialCard
                            href={"/p/" + official.slug}
                            name={official.name}
                            office={official.office + " · " + jurisdiction.name}
                            party={null}
                            level="Local"
                            portrait={official.portrait}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : <p className="na">{jurisdiction.name} officials are not in this checkout.</p>}
                  {jurisdiction.lookup_url ? (
                    <p>
                      {jurisdiction.lookup_heading || ("Official " + jurisdiction.name + " district lookup")}: <a href={jurisdiction.lookup_url} rel="noopener noreferrer">{jurisdiction.lookup_label || "Official lookup"}</a>
                    </p>
                  ) : null}
                  {jurisdiction.offices.length ? (
                    <p>
                      Official local election offices:
                      {jurisdiction.offices.map((office, index) => (
                        <span key={office.url}>
                          {index ? " · " : " "}
                          <a href={office.url} rel="noopener noreferrer">{office.office}</a>
                        </span>
                      ))}
                    </p>
                  ) : null}
                </div>
              ))}
            </section>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function ZipOfficialCard({
  href,
  name,
  office,
  party,
  level,
  badge,
  portrait,
}: {
  href: string;
  name: string;
  office: string;
  party?: string | null;
  level: string;
  badge?: string | null;
  portrait?: PortraitThumb;
}) {
  const mark = party || badge || "";
  return (
    <Link className="zip-card" href={href}>
      <span className="zip-card-top">
        <span className="zip-card-level">{level}</span>
        {mark ? <span className="party-mark">{mark}</span> : null}
      </span>
      <span className="zip-card-body">
        <ZipCardThumb name={name} portrait={portrait} />
        <span className="zip-card-copy">
          <span className="zip-card-name">{name}</span>
          <span className="zip-card-office">{office}</span>
        </span>
      </span>
    </Link>
  );
}

function ZipCardThumb({ name, portrait }: { name: string; portrait?: PortraitThumb }) {
  const src = verifiedPortraitSrc(portrait);
  const [failed, setFailed] = useState(false);
  const show = Boolean(src) && !failed;
  return (
    <span className="zip-card-thumb">
      {show ? (
        <img
          src={src || undefined}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="object-cover object-top"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="zip-card-monogram" aria-hidden="true">{officialInitials(name)}</span>
      )}
    </span>
  );
}
