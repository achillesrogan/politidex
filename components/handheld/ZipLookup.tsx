"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ZIP_STORAGE_KEY,
  districtLabel,
  lookupZip,
  localOfficeFor,
  localPilotPlaces,
  matchCandidates,
  matchLocalOfficials,
  matchRoster,
  matchStateLegislator,
  normalizeZip,
  officeFor,
  shouldFinishPendingLookup,
  sldLabel,
  texasDistricts,
  vacantStateSeat,
  zipToKeepAfterLoad,
} from "@/lib/geo-lookup.mjs";

type District = { state: string; district: number; share?: number; label?: string; chamber?: string };
type StateLegislator = { slug: string; name: string; chamber: string; district: number; party?: string | null };
type LocalOfficial = { slug: string; name: string; office: string; jurisdiction: string; scope?: string };
type GeoShare = { fips: string; name: string; land_share?: number };
type Member = { slug: string; name: string; chamber: string; state: string; district: number | null; party: string | null };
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
};

type Store = {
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
  sldu: District[];
  sldl: District[];
  sldSplit: boolean;
  legislators: { legislators: StateLegislator[]; vacant?: { sldu?: number[]; sldl?: number[] } };
  counties: GeoShare[];
  places: GeoShare[];
  localOfficials: { officials: LocalOfficial[]; present?: boolean };
};

const initial: Store = {
  zip: "",
  status: "Enter a 5-digit ZIP. The lookup stays in this browser.",
  districts: [],
  split: false,
  roster: { members: [] },
  candidates: [],
  offices: null,
  ready: false,
  missing: false,
  zipDoc: null,
  lookedUp: false,
  sldu: [],
  sldl: [],
  sldSplit: false,
  legislators: { legislators: [], vacant: { sldu: [], sldl: [] } },
  counties: [],
  places: [],
  localOfficials: { officials: [], present: false },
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
  setStore({
    zipDoc,
    offices: officeDoc,
    candidates: candDoc.candidates || [],
    roster: rosterDoc || { members: [] },
    legislators: stateDoc || { legislators: [], vacant: { sldu: [], sldl: [] } },
    localOfficials: localDoc || { officials: [], present: false },
    missing: !zipDoc || zipDoc.present === false,
    ready: true,
    zip,
  });
  if (shouldFinishPendingLookup({ pending: pendingLookup, ready: true })) {
    pendingLookup = false;
    runLookup(store.zip);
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
    readGeoJson("/api/geo/local-officials", { present: false, officials: [] }),
  ]).then(([zipDoc, officeDoc, candDoc, rosterDoc, stateDoc, localDoc]) => {
    finishLoad({ zipDoc, officeDoc, candDoc, rosterDoc, stateDoc, localDoc });
  }).catch(() => {
    finishLoad({
      zipDoc: { present: false, zips: {} },
      officeDoc: { present: false, offices: {} },
      candDoc: { present: false, candidates: [] },
      rosterDoc: { members: [] },
      stateDoc: { present: false, legislators: [], vacant: { sldu: [], sldl: [] } },
      localDoc: { present: false, officials: [] },
    });
  });
}

function runLookup(value: string) {
  markEdited();
  if (!store.ready) {
    pendingLookup = true;
    ensureLoaded();
    setStore({ zip: value, lookedUp: true, status: "Loading district files…" });
    return;
  }
  pendingLookup = false;
  const code = normalizeZip(value);
  if (!code) {
    setStore({ zip: value, districts: [], sldu: [], sldl: [], sldSplit: false, split: false, counties: [], places: [], lookedUp: true, status: "Enter a 5-digit ZIP. The lookup stays in this browser." });
    return;
  }
  try { localStorage.setItem(ZIP_STORAGE_KEY, code); } catch { /* private mode */ }
  if (store.missing) {
    setStore({ zip: code, districts: [], sldu: [], sldl: [], sldSplit: false, split: false, counties: [], places: [], lookedUp: true, status: "District lookup files are not in this checkout." });
    return;
  }
  const hit = lookupZip(store.zipDoc, code);
  if (!hit) {
    setStore({ zip: code, districts: [], sldu: [], sldl: [], sldSplit: false, split: false, counties: [], places: [], lookedUp: true, status: "No Census ZCTA match for that ZIP in the stored relationship file." });
    return;
  }
  const texas = texasDistricts(hit);
  const local = localPilotPlaces(hit);
  setStore({
    zip: code,
    districts: hit.districts || [],
    sldu: texas.sldu,
    sldl: texas.sldl,
    sldSplit: Boolean(hit.sldu_split || hit.sldl_split),
    counties: local.counties,
    places: local.places,
    split: Boolean(hit.split),
    lookedUp: true,
    status: hit.split
      ? "This ZIP overlaps more than one congressional district. Every overlapping district is listed. Confirm a residence with the official election office. Politidex does not collect street addresses."
      : "Matched from the Census ZCTA-to-district relationship file. Confirm with the official election office.",
  });
}

export default function ZipLookup({ fieldsOnly = false, resultsOnly = false }: { fieldsOnly?: boolean; resultsOnly?: boolean }) {
  const state = useZipStore();
  useEffect(() => { ensureLoaded(); }, []);

  if (fieldsOnly) {
    return (
      <form
        className="filter-group zip-lookup-controls"
        id="zip-lookup-fields"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          const input = event.currentTarget.querySelector<HTMLInputElement>("#zip-filter");
          runLookup(input?.value || state.zip);
        }}
      >
        <label htmlFor="zip-filter">ZIP</label>
        <div className="zip-lookup-row">
          <input
            id="zip-filter"
            inputMode="numeric"
            autoComplete="postal-code"
            enterKeyHint="go"
            maxLength={5}
            value={state.zip}
            placeholder="5-digit ZIP"
            onChange={(event) => {
              markEdited();
              setStore({ zip: event.target.value.replace(/\D/g, "").slice(0, 5) });
            }}
          />
          <button type="submit" className="chip" id="zip-lookup-go">Look up ZIP</button>
        </div>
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
  useEffect(() => {
    if (!state.lookedUp) return;
    const key = [state.zip, state.ready ? "ready" : "loading", state.status, state.districts.length].join("|");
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
  const local = localPilotPlaces({ counties: state.counties, places: state.places });
  const showLocal = local.local;
  const harrisOfficials = matchLocalOfficials(state.localOfficials, "harris");
  const houstonOfficials = matchLocalOfficials(state.localOfficials, "houston");
  const harrisOffice = localOfficeFor(state.offices, "48201");
  const houstonOffice = localOfficeFor(state.offices, "4835000");

  return (
    <section className="zip-lookup" id="zip-lookup" aria-labelledby="zip-lookup-heading">
      <h2 id="zip-lookup-heading">ZIP lookup</h2>
      <p className="hint">The 5-digit ZIP stays in this browser. It is not placed in the page URL, a query string, or a server lookup. Optional: this device can remember the last ZIP in localStorage.</p>
      <p className="hint" id="zip-lookup-status" role="status">{state.ready ? state.status : "Loading district files…"}</p>
      {state.districts.length || showTexas || showLocal ? (
        <div id="zip-lookup-results">
          {state.split ? <p className="zip-split-note">Split ZIP: more than one congressional district overlaps this Census ZCTA.</p> : null}
          <ul className="zip-district-list">
            {state.districts.map((district) => {
              const matched = matchRoster(state.roster, district);
              const office = officeFor(state.offices, district.state);
              return (
                <li key={district.state + "-" + district.district}>
                  <p>
                    <strong>{districtLabel(district)}</strong>
                    {district.share != null ? " · overlap share " + Math.round(district.share * 100) + "%" : ""}
                  </p>
                  <p>
                    Representative: {matched.house.length
                      ? matched.house.map((member) => <Link key={member.slug} href={"/p/" + member.slug}>{member.name}</Link>)
                      : "Current representative is not in this checkout."}
                  </p>
                  <p>
                    Senators: {matched.senate.length
                      ? matched.senate.map((member, index) => <span key={member.slug}>{index ? ", " : ""}<Link href={"/p/" + member.slug}>{member.name}</Link></span>)
                      : "Current senators are not in this checkout."}
                  </p>
                  {office ? (
                    <p>
                      Official election office: <a href={office.address_lookup_url} rel="noopener noreferrer">{office.office}</a>
                      {" · "}
                      <a href={office.vote_gov_url} rel="noopener noreferrer">Vote.gov</a>
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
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
          {showTexas ? (
            <div id="zip-state-legislature">
              <h3>State Legislature (Texas Pilot)</h3>
              <p className="hint">Texas Senate (sldu) and Texas House (sldl) districts come from the Census ZCTA relationship files. Split ZIPs list every overlapping district with land-area share. Confirm a residence with Who Represents Me. Politidex does not collect street addresses.</p>
              {state.sldu.length ? (
                <ul className="zip-sldu-list">
                  {state.sldu.map((district) => {
                    const member = matchStateLegislator(state.legislators, "sldu", district.district);
                    const vacant = vacantStateSeat(state.legislators, "sldu", district.district);
                    return (
                      <li key={"sldu-" + district.district}>
                        <p>
                          <strong>Texas Senate {sldLabel(district, "sldu")}</strong>
                          {district.share != null ? " · overlap share " + Math.round(district.share * 100) + "%" : ""}
                        </p>
                        <p>
                          State senator: {member
                            ? <Link href={"/p/" + member.slug}>{member.name}</Link>
                            : vacant
                              ? "The official Senate roster lists this seat as vacant."
                              : "Current state senator is not in this checkout."}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {state.sldl.length ? (
                <ul className="zip-sldl-list">
                  {state.sldl.map((district) => {
                    const member = matchStateLegislator(state.legislators, "sldl", district.district);
                    const vacant = vacantStateSeat(state.legislators, "sldl", district.district);
                    return (
                      <li key={"sldl-" + district.district}>
                        <p>
                          <strong>Texas House {sldLabel(district, "sldl")}</strong>
                          {district.share != null ? " · overlap share " + Math.round(district.share * 100) + "%" : ""}
                        </p>
                        <p>
                          State representative: {member
                            ? <Link href={"/p/" + member.slug}>{member.name}</Link>
                            : vacant
                              ? "The official House roster lists this seat as vacant."
                              : "Current state representative is not in this checkout."}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {state.sldSplit ? (
                <p className="zip-split-note">Split ZIP: more than one Texas legislative district overlaps this Census ZCTA.</p>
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
            </div>
          ) : states.includes("TX") ? (
            <p className="hint">Texas state legislative districts are not in this checkout. Use the official <a href="https://wrm.capitol.texas.gov/" rel="noopener noreferrer">Who Represents Me?</a> lookup.</p>
          ) : null}
          {showLocal ? (
            <div id="zip-local-officials">
              <h3>Local Officials & Elections (Houston / Harris County Pilot)</h3>
              <p className="hint">County and place overlap comes from the Census 2020 ZCTA relationship files. ZIP codes do not map 1:1 to Harris County commissioner precincts or Houston City Council districts. Confirm a residence with the official Harris County or City of Houston lookup. Politidex does not collect street addresses.</p>
              {local.harris ? (
                <p>
                  County: {state.counties.filter((row) => row.fips === "48201").map((row) => row.name + (row.land_share != null ? " · overlap share " + Math.round(row.land_share * 100) + "%" : "")).join(", ")}
                </p>
              ) : null}
              {local.houston ? (
                <p>
                  Place: {state.places.filter((row) => row.fips === "4835000").map((row) => row.name + (row.land_share != null ? " · overlap share " + Math.round(row.land_share * 100) + "%" : "")).join(", ")}
                </p>
              ) : null}
              {local.harris ? (
                <>
                  <p className="zip-split-note">Split jurisdiction: a Harris County ZIP can overlap more than one commissioner precinct. Every listed precinct official is shown until an official address lookup confirms the precinct.</p>
                  <ul className="zip-harris-list">
                    {(harrisOfficials.length ? harrisOfficials : []).map((official) => (
                      <li key={official.slug}>
                        <p>
                          <strong>{official.office}</strong>
                          {": "}
                          <Link href={"/p/" + official.slug}>{official.name}</Link>
                        </p>
                      </li>
                    ))}
                  </ul>
                  {!harrisOfficials.length ? <p className="na">Harris County officials are not in this checkout.</p> : null}
                  <p>
                    Official Harris County precinct lookup: <a href={(harrisOffice && harrisOffice.lookup_url) || "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts"} rel="noopener noreferrer">Harris County Commissioner Court Precincts</a>
                  </p>
                </>
              ) : null}
              {local.houston ? (
                <>
                  <p className="zip-split-note">Split jurisdiction: a Houston ZIP can overlap more than one City Council district. Every listed district official is shown until an official address lookup confirms the district.</p>
                  <ul className="zip-houston-list">
                    {(houstonOfficials.length ? houstonOfficials : []).map((official) => (
                      <li key={official.slug}>
                        <p>
                          <strong>{official.office}</strong>
                          {": "}
                          <Link href={"/p/" + official.slug}>{official.name}</Link>
                        </p>
                      </li>
                    ))}
                  </ul>
                  {!houstonOfficials.length ? <p className="na">City of Houston officials are not in this checkout.</p> : null}
                  <p>
                    Official Houston council lookup: <a href={(houstonOffice && houstonOffice.lookup_url) || "https://www.houstontx.gov/council/whoismycm.html"} rel="noopener noreferrer">Who Is My Council Member?</a>
                  </p>
                </>
              ) : null}
              <p>
                Official local election offices:
                {" "}
                <a href="https://www.harrisvotes.com/" rel="noopener noreferrer">Harris County Clerk Elections</a>
                {" · "}
                <a href="https://www.houstontx.gov/citysec/" rel="noopener noreferrer">City of Houston City Secretary / Elections</a>
              </p>
            </div>
          ) : null}
          <div id="zip-candidate-results">
            <h3>2027 and 2028 federal FEC filings</h3>
            <p className="hint">These rows are FEC candidate-master filings for the matched state or district. A filing is not certified ballot access.</p>
            {matchedCandidates.length ? (
              <ul>
                {matchedCandidates.map((row) => (
                  <li key={row.slug + row.election_year}>
                    <Link href={"/p/" + (row.incumbent_slug || row.slug)}>{row.name}</Link>
                    {" · "}
                    {row.election_year} {row.office}
                    {row.state ? " · " + row.state : ""}
                    {row.district ? "-" + row.district : ""}
                    {row.party ? " · " + row.party : ""}
                    {" · FEC filing, not certified ballot access"}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="na">No 2027 or 2028 FEC filings for this state or district are in this checkout.</p>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
