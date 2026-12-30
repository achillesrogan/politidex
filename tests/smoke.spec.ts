import { readFileSync } from "node:fs";
import { expect, test, type Page, type Response } from "@playwright/test";
import { isOneSentence } from "../lib/vote-summary.mjs";

const pages = [
  "/",
  "/about",
  "/methodology",
  "/privacy",
  "/terms",
  "/corrections",
  "/definitions",
  "/data-sources",
  "/analytics",
  "/forecasts",
  "/trending",
  "/search",
  "/more",
  "/reply/verify",
];

const retired = ["/people", "/connections", "/money-flow", "/politi-matrix", "/compare", "/login", "/sign-in", "/auth"];

const signedOut = ["/account", "/account?delete=confirm", "/reply/review"];

const missing = ["/not-a-real-page", "/p/_none", "/org/_none"];

async function expectHandheld(page: Page, response: Response | null) {
  await expect(page.locator(".field-app")).toBeVisible();
  const robots = await page.locator('meta[name="robots"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute("content") || ""));
  expect(robots.some((content) => /noindex/i.test(content))).toBe(true);
  expect((await response?.headerValue("x-robots-tag")) || "").toMatch(/noindex/i);
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link", { name: "Browse" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Browse" })).toHaveAttribute("href", "/");
  await expect(nav.getByRole("link", { name: "Search" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Compare" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Money" })).toHaveCount(0);
  await expect(nav.getByRole("button", { name: "More" })).toBeVisible();
  await expect(nav.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.locator("a.brand")).toHaveAttribute("href", "/");
  const hrefs = await nav.locator("a").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href") || ""));
  expect(hrefs.some((href) => /analytics|forecasts|trending|politi-matrix|money-flow|connections|compare|\/people|\/login|\/sign-in|\/search/.test(href))).toBe(false);
}

for (const path of pages) {
  test(path + " uses the handheld shell and noindex", async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBeLessThan(400);
    await expectHandheld(page, response);
    if (path === "/") await expect(page.getByRole("heading", { name: "A field guide to U.S. federal officials" })).toBeVisible();
    if (path === "/about") {
      await expect(page.getByRole("heading", { name: "An open-source public record of power" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "A field guide to U.S. politicians, built only from verifiable records" })).toBeVisible();
      await expect(page.getByText("Politidex is built to be the second edge of that sword")).toBeVisible();
    }
    if (path === "/corrections") await expect(page.getByText("This form is not open yet.")).toBeVisible();
    if (path === "/reply/verify") await expect(page.getByText("This link is not valid.")).toBeVisible();
  });
}

for (const path of retired) {
  test(path + " redirects to browse", async ({ page }) => {
    const response = await page.goto(path + (path === "/people" ? "?q=ada" : path === "/compare" ? "?who=ada,bea" : ""));
    expect(response?.status()).toBeLessThan(400);
    expect(new URL(page.url()).pathname).toBe("/");
    if (path === "/people") expect(new URL(page.url()).searchParams.get("q")).toBe("ada");
    await expectHandheld(page, response);
    await expect(page.getByRole("heading", { name: "A field guide to U.S. federal officials" })).toBeVisible();
  });
}

for (const path of signedOut) {
  test(path + " sends a signed-out visitor to sign-in", async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBeLessThan(400);
    expect(new URL(page.url()).pathname).toBe("/");
    expect(new URL(page.url()).searchParams.get("signin")).toBe("1");
    expect(response?.request().redirectedFrom()).toBeTruthy();
    await expectHandheld(page, response);
    await expect(page.getByRole("dialog", { name: "Sign in" })).toBeVisible();
    await expect(page.getByText("Sign-in is not available yet")).toBeVisible();
  });
}

for (const path of missing) {
  test(path + " uses the handheld shell and noindex", async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expectHandheld(page, response);
  });
}

test("brand link returns to the home page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "A field guide to U.S. federal officials" })).toBeVisible();
  await page.locator("a.brand").click();
  await expect(page).toHaveURL("/");
  await page.goto("/about");
  await page.locator("a.brand").click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "A field guide to U.S. federal officials" })).toBeVisible();
});

test("search redirects onto browse and keeps the query", async ({ page }) => {
  await page.goto("/search?q=ada");
  await expect(page).toHaveURL("/?q=ada");
  await expect(page.locator("#name-filter")).toHaveValue("ada");
  await expect(page.getByRole("heading", { name: "A field guide to U.S. federal officials" })).toBeVisible();
});

test("browse ZIP lookup stays in the browser and does not put the ZIP in the URL", async ({ page }) => {
  await page.goto("/");
  const zip = page.locator("#name-filter");
  await expect(page.locator("#state-filter")).toBeVisible();
  await expect(zip).toBeVisible();
  await zip.fill("85033");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-status")).toBeVisible();
  expect(page.url()).not.toContain("85033");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
  await expect(page.locator("#zip-lookup-status")).toContainText(/not in this checkout|Census ZCTA|5-digit ZIP|Loading district/i);
});

test("split ZIP rendering lists every overlapping district when lookup files are mocked", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "85033": {
            split: true,
            districts: [
              { state: "AZ", district: 9, share: 0.6 },
              { state: "AZ", district: 8, share: 0.4 },
            ],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: {
          AZ: {
            name: "Arizona",
            office: "Elections Division, Office of the Secretary of State",
            election_url: "https://azsos.gov/elections",
            address_lookup_url: "https://azsos.gov/elections",
            vote_gov_url: "https://vote.gov/",
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        members: [
          { slug: "example-house-9", name: "House Nine", chamber: "house", state: "AZ", district: 9, party: "Democratic" },
          { slug: "example-house-8", name: "House Eight", chamber: "house", state: "AZ", district: 8, party: "Republican" },
          { slug: "example-senate", name: "Senate Example", chamber: "senate", state: "AZ", district: null, party: "Independent" },
        ],
      }),
    });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        candidates: [
          { slug: "fec-h6az01234", name: "EXAMPLE, HOUSE", office: "House", state: "AZ", district: 9, election_year: 2028, party: "DEM", filing_label: "FEC filing, not certified ballot access" },
        ],
      }),
    });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ present: false, legislators: [], vacant: { sldu: [], sldl: [] } }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("85033");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  await expect(page.locator("#zip-lookup-results").getByText("AZ-9", { exact: true })).toBeVisible();
  await expect(page.locator("#zip-lookup-results").getByText("AZ-8", { exact: true })).toBeVisible();
  await expect(page.getByText("Split ZIP")).toBeVisible();
  await expect(page.getByRole("link", { name: "House Nine" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Vote.gov" }).first()).toBeVisible();
  await expect(page.getByText("FEC filing, not certified ballot access").first()).toBeVisible();
  expect(page.url()).not.toContain("85033");
});

test("a candidate profile degrades when the FEC snapshot is absent", async ({ page }) => {
  const response = await page.goto("/p/fec-h6az01234");
  expect(response?.status()).toBe(404);
  await expect(page.locator(".field-app")).toBeVisible();
});

test("Texas ZIP lookup shows state legislative districts and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "77008": {
            split: true,
            districts: [
              { state: "TX", district: 18, share: 0.51 },
              { state: "TX", district: 7, share: 0.49 },
            ],
            sldu: [{ state: "TX", district: 15, label: "TX-SD-15", share: 1 }],
            sldu_split: false,
            sldl: [
              { state: "TX", district: 145, label: "TX-HD-145", share: 0.65 },
              { state: "TX", district: 134, label: "TX-HD-134", share: 0.35 },
            ],
            sldl_split: true,
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: {
          TX: {
            name: "Texas",
            office: "Elections Division, Office of the Secretary of State",
            election_url: "https://www.sos.texas.gov/elections",
            address_lookup_url: "https://www.sos.texas.gov/elections",
            vote_gov_url: "https://vote.gov/",
            statewide_candidates_url: "https://www.sos.texas.gov/elections/find-current-election-information",
            voter_registration_url: "https://www.votetexas.gov/register-to-vote/index.html",
            who_represents_me_url: "https://wrm.capitol.texas.gov/",
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        legislators: [
          { slug: "tx-sen-15", name: "Molly Cook", chamber: "senate", district: 15, party: "Democratic" },
          { slug: "tx-rep-134", name: "Ann Johnson", chamber: "house", district: 134, party: "Democratic" },
          { slug: "tx-rep-145", name: "Christina Morales", chamber: "house", district: 145, party: "Democratic" },
        ],
        vacant: { sldu: [14], sldl: [1, 93, 96, 98] },
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("77008");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-state-legislature")).toBeVisible();
  await expect(page.getByRole("heading", { name: "State Legislature (Texas Pilot)" })).toBeVisible();
  await expect(page.getByText("TX-SD-15")).toBeVisible();
  await expect(page.getByText("TX-HD-145")).toBeVisible();
  await expect(page.getByText("TX-HD-134")).toBeVisible();
  await expect(page.getByRole("link", { name: "Molly Cook" })).toHaveAttribute("href", "/p/tx-sen-15");
  await expect(page.getByRole("link", { name: "Ann Johnson" })).toHaveAttribute("href", "/p/tx-rep-134");
  await expect(page.getByRole("link", { name: /Who Represents Me/ })).toHaveAttribute("href", "https://wrm.capitol.texas.gov/");
  await expect(page.getByRole("link", { name: "Texas Secretary of State" })).toBeVisible();
  expect(page.url()).not.toContain("77008");
});

test("a non-Texas ZIP does not show the Texas legislature pilot section", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "85033": {
            split: true,
            districts: [
              { state: "AZ", district: 9, share: 0.6 },
              { state: "AZ", district: 8, share: 0.4 },
            ],
          },
        },
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("85033");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  await expect(page.locator("#zip-state-legislature")).toHaveCount(0);
  expect(page.url()).not.toContain("85033");
});

test("a Texas state legislator profile degrades when the snapshot is absent", async ({ page }) => {
  const response = await page.goto("/p/tx-sen-15");
  expect(response?.status()).toBe(404);
  await expect(page.locator(".field-app")).toBeVisible();
});

test("Houston / Harris ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "77008": {
            split: true,
            districts: [
              { state: "TX", district: 18, share: 0.51 },
              { state: "TX", district: 7, share: 0.49 },
            ],
            sldu: [{ state: "TX", district: 15, label: "TX-SD-15", share: 1 }],
            sldl: [
              { state: "TX", district: 145, label: "TX-HD-145", share: 0.65 },
              { state: "TX", district: 134, label: "TX-HD-134", share: 0.35 },
            ],
            counties: [{ fips: "48201", name: "Harris County", land_share: 1 }],
            places: [{ fips: "4835000", name: "Houston city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48201": { kind: "county", fips: "48201", slug: "harris", name: "Harris County", lookup_url: "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts", lookup_label: "Harris County Commissioner Court Precincts", lookup_heading: "Official Harris County precinct lookup", offices: [{ office: "Harris County Clerk Elections", url: "https://www.harrisvotes.com/" }] },
          "4835000": { kind: "place", fips: "4835000", slug: "houston", name: "City of Houston", lookup_url: "https://www.houstontx.gov/council/whoismycm.html", lookup_label: "Who Is My Council Member?", lookup_heading: "Official Houston council lookup", offices: [{ office: "City of Houston City Secretary / Elections", url: "https://www.houstontx.gov/citysec/" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        pilot: "Houston / Harris County",
        officials: [
          { slug: "tx-harris-county-judge", name: "Lina Hidalgo", office: "Harris County Judge", jurisdiction: "harris", county_fips: "48201", scope: "countywide" },
          { slug: "tx-houston-mayor", name: "John Whitmire", office: "Mayor of Houston", jurisdiction: "houston", place_fips: "4835000", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("77008");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections (Houston / Harris County Pilot)" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Lina Hidalgo" })).toHaveAttribute("href", "/p/tx-harris-county-judge");
  await expect(page.getByRole("link", { name: "John Whitmire" })).toHaveAttribute("href", "/p/tx-houston-mayor");
  await expect(page.getByRole("link", { name: "Harris County Clerk Elections" })).toHaveAttribute("href", "https://www.harrisvotes.com/");
  await expect(page.getByRole("link", { name: "City of Houston City Secretary / Elections" })).toHaveAttribute("href", "https://www.houstontx.gov/citysec/");
  await expect(page.getByRole("link", { name: "Harris County Commissioner Court Precincts" })).toHaveAttribute("href", "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts");
  await expect(page.getByRole("link", { name: "Who Is My Council Member?" })).toHaveAttribute("href", "https://www.houstontx.gov/council/whoismycm.html");
  expect(page.url()).not.toContain("77008");
});

test("a mocked second metro ZIP lookup renders local officials with no UI changes", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "78701": {
            split: false,
            districts: [{ state: "TX", district: 37, share: 1 }],
            counties: [{ fips: "48453", name: "Travis County", land_share: 1 }],
            places: [{ fips: "4805000", name: "Austin city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48453": { kind: "county", fips: "48453", slug: "travis", name: "Travis County", lookup_url: "https://www.traviscountytx.gov/commissioners-court/gis-comm-pct", lookup_label: "Travis County Commissioner Precinct Lookup", lookup_heading: "Official Travis County precinct lookup", offices: [{ office: "Travis County Clerk Elections", url: "https://votetravis.gov/" }] },
          "4805000": { kind: "place", fips: "4805000", slug: "austin", name: "City of Austin", lookup_url: "https://www.austintexas.gov/council/district-map", lookup_label: "City Council District Map", lookup_heading: "Official Austin council district lookup", offices: [{ office: "City of Austin City Clerk / Elections", url: "https://www.austintexas.gov/clerk/programs/elections" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48453": { fips: "48453", slug: "travis", kind: "county", name: "Travis County" },
          "4805000": { fips: "4805000", slug: "austin", kind: "place", name: "City of Austin" },
        },
        officials: [
          { slug: "tx-travis-county-judge", name: "County Judge Example", office: "Travis County Judge", jurisdiction: "travis", county_fips: "48453", scope: "countywide" },
          { slug: "tx-austin-mayor", name: "Mayor Example", office: "Mayor of Austin", jurisdiction: "austin", place_fips: "4805000", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("78701");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Travis County")).toBeVisible();
  await expect(page.getByText("Place: City of Austin")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-travis-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-austin-mayor");
  await expect(page.getByRole("link", { name: "Travis County Commissioner Precinct Lookup" })).toHaveAttribute("href", "https://www.traviscountytx.gov/commissioners-court/gis-comm-pct");
  await expect(page.getByRole("link", { name: "City Council District Map" })).toHaveAttribute("href", "https://www.austintexas.gov/council/district-map");
  await expect(page.getByRole("link", { name: "Travis County Clerk Elections" })).toHaveAttribute("href", "https://votetravis.gov/");
  await expect(page.getByRole("link", { name: "City of Austin City Clerk / Elections" })).toHaveAttribute("href", "https://www.austintexas.gov/clerk/programs/elections");
  expect(page.url()).not.toContain("78701");
});

test("Fort Worth / Tarrant ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "76102": {
            split: false,
            districts: [{ state: "TX", district: 12, share: 1 }],
            counties: [{ fips: "48439", name: "Tarrant County", land_share: 1 }],
            places: [{ fips: "4827000", name: "Fort Worth city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48439": { kind: "county", fips: "48439", slug: "tarrant", name: "Tarrant County", lookup_url: "https://www.tarrantcountytx.gov/en/elections/interactive-maps/voting-precinct-maps.html", lookup_label: "Tarrant County voting precinct maps", lookup_heading: "Official Tarrant County precinct lookup", offices: [{ office: "Tarrant County Elections", url: "https://www.tarrantcountytx.gov/en/elections.html" }] },
          "4827000": { kind: "place", fips: "4827000", slug: "fort-worth", name: "City of Fort Worth", lookup_url: "https://www.fortworthtexas.gov/my-area", lookup_label: "My Area council district lookup", lookup_heading: "Official Fort Worth council district lookup", offices: [{ office: "City of Fort Worth City Secretary / Elections", url: "https://www.fortworthtexas.gov/departments/citysecretary/elections" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48439": { fips: "48439", slug: "tarrant", kind: "county", name: "Tarrant County" },
          "4827000": { fips: "4827000", slug: "fort-worth", kind: "place", name: "City of Fort Worth" },
        },
        officials: [
          { slug: "tx-tarrant-county-judge", name: "County Judge Example", office: "Tarrant County Judge", jurisdiction: "tarrant", county_fips: "48439", scope: "countywide" },
          { slug: "tx-fort-worth-mayor", name: "Mayor Example", office: "Mayor of Fort Worth", jurisdiction: "fort-worth", place_fips: "4827000", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("76102");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Tarrant County")).toBeVisible();
  await expect(page.getByText("Place: City of Fort Worth")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-tarrant-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-fort-worth-mayor");
  await expect(page.getByRole("link", { name: "Tarrant County voting precinct maps" })).toHaveAttribute("href", "https://www.tarrantcountytx.gov/en/elections/interactive-maps/voting-precinct-maps.html");
  await expect(page.getByRole("link", { name: "My Area council district lookup" })).toHaveAttribute("href", "https://www.fortworthtexas.gov/my-area");
  await expect(page.getByRole("link", { name: "Tarrant County Elections" })).toHaveAttribute("href", "https://www.tarrantcountytx.gov/en/elections.html");
  await expect(page.getByRole("link", { name: "City of Fort Worth City Secretary / Elections" })).toHaveAttribute("href", "https://www.fortworthtexas.gov/departments/citysecretary/elections");
  expect(page.url()).not.toContain("76102");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Dallas / Dallas County ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "75201": {
            split: false,
            districts: [{ state: "TX", district: 30, share: 1 }],
            counties: [{ fips: "48113", name: "Dallas County", land_share: 1 }],
            places: [{ fips: "4819000", name: "Dallas city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48113": { kind: "county", fips: "48113", slug: "dallas-county", name: "Dallas County", lookup_url: "https://www.dallascounty.org/government/comcrt/whois.php", lookup_label: "Who is My Commissioner?", lookup_heading: "Official Dallas County commissioner lookup", offices: [{ office: "Dallas County Elections Department", url: "https://www.dallascountyvotes.org/" }] },
          "4819000": { kind: "place", fips: "4819000", slug: "dallas", name: "City of Dallas", lookup_url: "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx", lookup_label: "City Council District Map", lookup_heading: "Official Dallas council district lookup", offices: [{ office: "City of Dallas City Secretary / Elections", url: "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48113": { fips: "48113", slug: "dallas-county", kind: "county", name: "Dallas County" },
          "4819000": { fips: "4819000", slug: "dallas", kind: "place", name: "City of Dallas" },
        },
        officials: [
          { slug: "tx-dallas-county-county-judge", name: "County Judge Example", office: "Dallas County Judge", jurisdiction: "dallas-county", county_fips: "48113", scope: "countywide" },
          { slug: "tx-dallas-mayor", name: "Mayor Example", office: "Mayor of Dallas", jurisdiction: "dallas", place_fips: "4819000", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("75201");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Dallas County")).toBeVisible();
  await expect(page.getByText("Place: City of Dallas")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-dallas-county-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-dallas-mayor");
  await expect(page.getByRole("link", { name: "Who is My Commissioner?" })).toHaveAttribute("href", "https://www.dallascounty.org/government/comcrt/whois.php");
  await expect(page.getByRole("link", { name: "City Council District Map" })).toHaveAttribute("href", "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx");
  await expect(page.getByRole("link", { name: "Dallas County Elections Department" })).toHaveAttribute("href", "https://www.dallascountyvotes.org/");
  await expect(page.getByRole("link", { name: "City of Dallas City Secretary / Elections" })).toHaveAttribute("href", "https://dallascityhall.com/government/citysecretary/elections/Pages/elections.aspx");
  expect(page.url()).not.toContain("75201");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("San Antonio / Bexar ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "78205": {
            split: false,
            districts: [{ state: "TX", district: 20, share: 1 }],
            counties: [{ fips: "48029", name: "Bexar County", land_share: 1 }],
            places: [{ fips: "4865000", name: "San Antonio city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48029": { kind: "county", fips: "48029", slug: "bexar", name: "Bexar County", lookup_url: "https://maps.bexar.org/PrecinctFinder/", lookup_label: "Who Represents Me? Precinct Finder", lookup_heading: "Official Bexar County precinct lookup", offices: [{ office: "Bexar County Elections Department", url: "https://www.bexar.org/m/directory/department?did=40" }] },
          "4865000": { kind: "place", fips: "4865000", slug: "san-antonio", name: "City of San Antonio", lookup_url: "https://www.sanantonio.gov/Council/Find-My-Council-Member", lookup_label: "Find My Council Member", lookup_heading: "Official San Antonio council district lookup", offices: [{ office: "City of San Antonio City Clerk / Elections", url: "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48029": { fips: "48029", slug: "bexar", kind: "county", name: "Bexar County" },
          "4865000": { fips: "4865000", slug: "san-antonio", kind: "place", name: "City of San Antonio" },
        },
        officials: [
          { slug: "tx-bexar-county-judge", name: "County Judge Example", office: "Bexar County Judge", jurisdiction: "bexar", county_fips: "48029", scope: "countywide" },
          { slug: "tx-san-antonio-mayor", name: "Mayor Example", office: "Mayor of San Antonio", jurisdiction: "san-antonio", place_fips: "4865000", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("78205");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Bexar County")).toBeVisible();
  await expect(page.getByText("Place: City of San Antonio")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-bexar-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-san-antonio-mayor");
  await expect(page.getByRole("link", { name: "Who Represents Me? Precinct Finder" })).toHaveAttribute("href", "https://maps.bexar.org/PrecinctFinder/");
  await expect(page.getByRole("link", { name: "Find My Council Member" })).toHaveAttribute("href", "https://www.sanantonio.gov/Council/Find-My-Council-Member");
  await expect(page.getByRole("link", { name: "Bexar County Elections Department" })).toHaveAttribute("href", "https://www.bexar.org/m/directory/department?did=40");
  await expect(page.getByRole("link", { name: "City of San Antonio City Clerk / Elections" })).toHaveAttribute("href", "https://www.sa.gov/Directory/Departments/OCC/Government/Elections-Campaign-Finance/Elections");
  expect(page.url()).not.toContain("78205");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("El Paso / El Paso County ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "79901": {
            split: false,
            districts: [{ state: "TX", district: 16, share: 1 }],
            counties: [{ fips: "48141", name: "El Paso County", land_share: 1 }],
            places: [{ fips: "4824000", name: "El Paso city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48141": { kind: "county", fips: "48141", slug: "el-paso-county", name: "El Paso County", lookup_url: "https://epcountyvotestx.gov/maps/county-commissioner-maps", lookup_label: "County Commissioner Precincts 1-4 Maps", lookup_heading: "Official El Paso County precinct lookup", offices: [{ office: "El Paso County Elections Department", url: "https://www.epcountyvotes.com/" }] },
          "4824000": { kind: "place", fips: "4824000", slug: "el-paso", name: "City of El Paso", lookup_url: "https://gis.elpasotexas.gov/districting/", lookup_label: "Find Your Representative", lookup_heading: "Official El Paso council district lookup", offices: [{ office: "City of El Paso City Clerk / Elections", url: "https://www2.elpasotexas.gov/municipal-clerk/CCElectionDocs/elections/" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48141": { fips: "48141", slug: "el-paso-county", kind: "county", name: "El Paso County" },
          "4824000": { fips: "4824000", slug: "el-paso", kind: "place", name: "City of El Paso" },
        },
        officials: [
          { slug: "tx-el-paso-county-county-judge", name: "County Judge Example", office: "El Paso County Judge", jurisdiction: "el-paso-county", county_fips: "48141", scope: "countywide" },
          { slug: "tx-el-paso-mayor", name: "Mayor Example", office: "Mayor of El Paso", jurisdiction: "el-paso", place_fips: "4824000", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("79901");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: El Paso County")).toBeVisible();
  await expect(page.getByText("Place: City of El Paso")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-el-paso-county-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-el-paso-mayor");
  await expect(page.getByRole("link", { name: "County Commissioner Precincts 1-4 Maps" })).toHaveAttribute("href", "https://epcountyvotestx.gov/maps/county-commissioner-maps");
  await expect(page.getByRole("link", { name: "Find Your Representative" })).toHaveAttribute("href", "https://gis.elpasotexas.gov/districting/");
  await expect(page.getByRole("link", { name: "El Paso County Elections Department" })).toHaveAttribute("href", "https://www.epcountyvotes.com/");
  await expect(page.getByRole("link", { name: "City of El Paso City Clerk / Elections" })).toHaveAttribute("href", "https://www2.elpasotexas.gov/municipal-clerk/CCElectionDocs/elections/");
  expect(page.url()).not.toContain("79901");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Collin County / Plano ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "75074": {
            split: false,
            districts: [{ state: "TX", district: 3, share: 1 }],
            counties: [{ fips: "48085", name: "Collin County", land_share: 1 }],
            places: [{ fips: "4858016", name: "Plano city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48085": { kind: "county", fips: "48085", slug: "collin", name: "Collin County", lookup_url: "https://www.collincountytx.gov/government/commissioners-court/precincts", lookup_label: "Precincts and State Districts", lookup_heading: "Official Collin County precinct lookup", offices: [{ office: "Collin County Elections", url: "https://www.collincountytx.gov/elections" }] },
          "4858016": { kind: "place", fips: "4858016", slug: "plano", name: "City of Plano", lookup_url: "https://www.plano.gov/asset/cc9999c9-3306-450d-92d0-8bbc03356b89", lookup_label: "City Council District Map", lookup_heading: "Official Plano council district lookup", offices: [{ office: "City of Plano Elections", url: "https://www.plano.gov/elections" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48085": { fips: "48085", slug: "collin", kind: "county", name: "Collin County" },
          "4858016": { fips: "4858016", slug: "plano", kind: "place", name: "City of Plano" },
        },
        officials: [
          { slug: "tx-collin-county-judge", name: "County Judge Example", office: "Collin County Judge", jurisdiction: "collin", county_fips: "48085", scope: "countywide" },
          { slug: "tx-plano-mayor", name: "Mayor Example", office: "Mayor of Plano", jurisdiction: "plano", place_fips: "4858016", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("75074");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Collin County")).toBeVisible();
  await expect(page.getByText("Place: City of Plano")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-collin-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-plano-mayor");
  await expect(page.getByRole("link", { name: "Precincts and State Districts" })).toHaveAttribute("href", "https://www.collincountytx.gov/government/commissioners-court/precincts");
  await expect(page.getByRole("link", { name: "City Council District Map" })).toHaveAttribute("href", "https://www.plano.gov/asset/cc9999c9-3306-450d-92d0-8bbc03356b89");
  await expect(page.getByRole("link", { name: "Collin County Elections" })).toHaveAttribute("href", "https://www.collincountytx.gov/elections");
  await expect(page.getByRole("link", { name: "City of Plano Elections" })).toHaveAttribute("href", "https://www.plano.gov/elections");
  expect(page.url()).not.toContain("75074");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Denton County / Denton ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "76201": {
            split: false,
            districts: [{ state: "TX", district: 13, share: 1 }],
            counties: [{ fips: "48121", name: "Denton County", land_share: 1 }],
            places: [{ fips: "4819972", name: "Denton city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48121": { kind: "county", fips: "48121", slug: "denton-county", name: "Denton County", lookup_url: "https://www.dentoncounty.gov/216/Precinct-1-Map", lookup_label: "Commissioner Precinct Maps", lookup_heading: "Official Denton County precinct lookup", offices: [{ office: "Denton County Elections", url: "https://www.votedenton.gov/" }] },
          "4819972": { kind: "place", fips: "4819972", slug: "denton", name: "City of Denton", lookup_url: "https://www.cityofdenton.com/DocumentCenter/View/4843/All-City-Council-Voter-Districts-PDF", lookup_label: "City Council District Map", lookup_heading: "Official Denton council district lookup", offices: [{ office: "City of Denton Elections", url: "https://www.cityofdenton.com/421/Elections" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48121": { fips: "48121", slug: "denton-county", kind: "county", name: "Denton County" },
          "4819972": { fips: "4819972", slug: "denton", kind: "place", name: "City of Denton" },
        },
        officials: [
          { slug: "tx-denton-county-county-judge", name: "County Judge Example", office: "Denton County Judge", jurisdiction: "denton-county", county_fips: "48121", scope: "countywide" },
          { slug: "tx-denton-mayor", name: "Mayor Example", office: "Mayor of Denton", jurisdiction: "denton", place_fips: "4819972", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("76201");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Denton County")).toBeVisible();
  await expect(page.getByText("Place: City of Denton")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-denton-county-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-denton-mayor");
  await expect(page.getByRole("link", { name: "Commissioner Precinct Maps" })).toHaveAttribute("href", "https://www.dentoncounty.gov/216/Precinct-1-Map");
  await expect(page.getByRole("link", { name: "City Council District Map" })).toHaveAttribute("href", "https://www.cityofdenton.com/DocumentCenter/View/4843/All-City-Council-Voter-Districts-PDF");
  await expect(page.getByRole("link", { name: "Denton County Elections" })).toHaveAttribute("href", "https://www.votedenton.gov/");
  await expect(page.getByRole("link", { name: "City of Denton Elections" })).toHaveAttribute("href", "https://www.cityofdenton.com/421/Elections");
  expect(page.url()).not.toContain("76201");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Hidalgo County / McAllen ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "78501": {
            split: false,
            districts: [{ state: "TX", district: 15, share: 1 }],
            counties: [{ fips: "48215", name: "Hidalgo County", land_share: 1 }],
            places: [{ fips: "4845384", name: "McAllen city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48215": { kind: "county", fips: "48215", slug: "hidalgo", name: "Hidalgo County", lookup_url: "https://www.hidalgocounty.us/487/Maps", lookup_label: "Hidalgo County Precinct Maps", lookup_heading: "Official Hidalgo County precinct lookup", offices: [{ office: "Hidalgo County Elections Department", url: "https://www.hidalgocounty.us/105/Elections-Department" }] },
          "4845384": { kind: "place", fips: "4845384", slug: "mcallen", name: "City of McAllen", lookup_url: "https://www.mcallen.net/images/default-source/city-commission/electiondistrictsall.png?sfvrsn=2", lookup_label: "City Commission District Map", lookup_heading: "Official McAllen commission district lookup", offices: [{ office: "City of McAllen City Secretary / Elections", url: "https://mcallen.net/departments/secretary/city-elections" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48215": { fips: "48215", slug: "hidalgo", kind: "county", name: "Hidalgo County" },
          "4845384": { fips: "4845384", slug: "mcallen", kind: "place", name: "City of McAllen" },
        },
        officials: [
          { slug: "tx-hidalgo-county-judge", name: "County Judge Example", office: "Hidalgo County Judge", jurisdiction: "hidalgo", county_fips: "48215", scope: "countywide" },
          { slug: "tx-mcallen-mayor", name: "Mayor Example", office: "Mayor of McAllen", jurisdiction: "mcallen", place_fips: "4845384", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("78501");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Hidalgo County")).toBeVisible();
  await expect(page.getByText("Place: City of McAllen")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-hidalgo-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-mcallen-mayor");
  await expect(page.getByRole("link", { name: "Hidalgo County Precinct Maps" })).toHaveAttribute("href", "https://www.hidalgocounty.us/487/Maps");
  await expect(page.getByRole("link", { name: "City Commission District Map" })).toHaveAttribute("href", "https://www.mcallen.net/images/default-source/city-commission/electiondistrictsall.png?sfvrsn=2");
  await expect(page.getByRole("link", { name: "Hidalgo County Elections Department" })).toHaveAttribute("href", "https://www.hidalgocounty.us/105/Elections-Department");
  await expect(page.getByRole("link", { name: "City of McAllen City Secretary / Elections" })).toHaveAttribute("href", "https://mcallen.net/departments/secretary/city-elections");
  expect(page.url()).not.toContain("78501");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Fort Bend County / Sugar Land ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "77479": {
            split: false,
            districts: [{ state: "TX", district: 22, share: 1 }],
            counties: [{ fips: "48157", name: "Fort Bend County", land_share: 1 }],
            places: [{ fips: "4870808", name: "Sugar Land city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48157": { kind: "county", fips: "48157", slug: "fort-bend", name: "Fort Bend County", lookup_url: "https://www.fortbendcountytx.gov/government/departments/commissioners-court/current-redistricting-boundaries-adopted-jan-1-2026", lookup_label: "Commissioner Precinct Boundaries", lookup_heading: "Official Fort Bend County precinct lookup", offices: [{ office: "Fort Bend County Elections", url: "https://www.fortbendcountytx.gov/government/departments/elections-voter-registration" }] },
          "4870808": { kind: "place", fips: "4870808", slug: "sugar-land", name: "City of Sugar Land", lookup_url: "https://www.sugarlandtx.gov/1714/Know-Your-District", lookup_label: "Know Your District", lookup_heading: "Official Sugar Land council district lookup", offices: [{ office: "City of Sugar Land City Clerk / Elections", url: "https://www.sugarlandtx.gov/101/City-Clerk" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48157": { fips: "48157", slug: "fort-bend", kind: "county", name: "Fort Bend County" },
          "4870808": { fips: "4870808", slug: "sugar-land", kind: "place", name: "City of Sugar Land" },
        },
        officials: [
          { slug: "tx-fort-bend-county-judge", name: "County Judge Example", office: "Fort Bend County Judge", jurisdiction: "fort-bend", county_fips: "48157", scope: "countywide" },
          { slug: "tx-sugar-land-mayor", name: "Mayor Example", office: "Mayor of Sugar Land", jurisdiction: "sugar-land", place_fips: "4870808", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("77479");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Fort Bend County")).toBeVisible();
  await expect(page.getByText("Place: City of Sugar Land")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-fort-bend-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-sugar-land-mayor");
  await expect(page.getByRole("link", { name: "Commissioner Precinct Boundaries" })).toHaveAttribute("href", "https://www.fortbendcountytx.gov/government/departments/commissioners-court/current-redistricting-boundaries-adopted-jan-1-2026");
  await expect(page.getByRole("link", { name: "Know Your District" })).toHaveAttribute("href", "https://www.sugarlandtx.gov/1714/Know-Your-District");
  await expect(page.getByRole("link", { name: "Fort Bend County Elections" })).toHaveAttribute("href", "https://www.fortbendcountytx.gov/government/departments/elections-voter-registration");
  await expect(page.getByRole("link", { name: "City of Sugar Land City Clerk / Elections" })).toHaveAttribute("href", "https://www.sugarlandtx.gov/101/City-Clerk");
  expect(page.url()).not.toContain("77479");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Montgomery County / Conroe ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "77301": {
            split: false,
            districts: [{ state: "TX", district: 8, share: 1 }],
            counties: [{ fips: "48339", name: "Montgomery County", land_share: 1 }],
            places: [{ fips: "4816432", name: "Conroe city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48339": { kind: "county", fips: "48339", slug: "montgomery", name: "Montgomery County", lookup_url: "https://gis.mctx.org/", lookup_label: "Montgomery County GIS lookup", lookup_heading: "Official Montgomery County precinct lookup", offices: [{ office: "Montgomery County Elections", url: "https://elections.mctx.org/" }] },
          "4816432": { kind: "place", fips: "4816432", slug: "conroe", name: "City of Conroe", lookup_url: "https://www.cityofconroe.org/services/geographic_information_system/interactive_maps/index.php", lookup_label: "Interactive Maps", lookup_heading: "Official Conroe district lookup", offices: [{ office: "City of Conroe Elections", url: "https://www.cityofconroe.org/government/elections.php" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48339": { fips: "48339", slug: "montgomery", kind: "county", name: "Montgomery County" },
          "4816432": { fips: "4816432", slug: "conroe", kind: "place", name: "City of Conroe" },
        },
        officials: [
          { slug: "tx-montgomery-county-judge", name: "County Judge Example", office: "Montgomery County Judge", jurisdiction: "montgomery", county_fips: "48339", scope: "countywide" },
          { slug: "tx-conroe-mayor", name: "Mayor Example", office: "Mayor of Conroe", jurisdiction: "conroe", place_fips: "4816432", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("77301");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Montgomery County")).toBeVisible();
  await expect(page.getByText("Place: City of Conroe")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-montgomery-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-conroe-mayor");
  await expect(page.getByRole("link", { name: "Montgomery County GIS lookup" })).toHaveAttribute("href", "https://gis.mctx.org/");
  await expect(page.getByRole("link", { name: "Interactive Maps" })).toHaveAttribute("href", "https://www.cityofconroe.org/services/geographic_information_system/interactive_maps/index.php");
  await expect(page.getByRole("link", { name: "Montgomery County Elections" })).toHaveAttribute("href", "https://elections.mctx.org/");
  await expect(page.getByRole("link", { name: "City of Conroe Elections" })).toHaveAttribute("href", "https://www.cityofconroe.org/government/elections.php");
  expect(page.url()).not.toContain("77301");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Williamson County / Round Rock ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "78664": {
            split: false,
            districts: [{ state: "TX", district: 31, share: 1 }],
            counties: [{ fips: "48491", name: "Williamson County", land_share: 1 }],
            places: [{ fips: "4863500", name: "Round Rock city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48491": { kind: "county", fips: "48491", slug: "williamson", name: "Williamson County", lookup_url: "https://www.wilcotx.gov/190/Maps", lookup_label: "Williamson County Maps", lookup_heading: "Official Williamson County precinct lookup", offices: [{ office: "Williamson County Elections", url: "https://www.wilcotx.gov/elections" }] },
          "4863500": { kind: "place", fips: "4863500", slug: "round-rock", name: "City of Round Rock", lookup_url: "https://www.roundrocktexas.gov/city-about-round-rock/city-council/", lookup_label: "Round Rock City Council", lookup_heading: "Official Round Rock council lookup", offices: [{ office: "City of Round Rock Elections", url: "https://www.roundrocktexas.gov/city-departments/administration/city-clerk/elections-elecciones/" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48491": { fips: "48491", slug: "williamson", kind: "county", name: "Williamson County" },
          "4863500": { fips: "4863500", slug: "round-rock", kind: "place", name: "City of Round Rock" },
        },
        officials: [
          { slug: "tx-williamson-county-judge", name: "County Judge Example", office: "Williamson County Judge", jurisdiction: "williamson", county_fips: "48491", scope: "countywide" },
          { slug: "tx-round-rock-mayor", name: "Mayor Example", office: "Mayor of Round Rock", jurisdiction: "round-rock", place_fips: "4863500", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("78664");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Williamson County")).toBeVisible();
  await expect(page.getByText("Place: City of Round Rock")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-williamson-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-round-rock-mayor");
  await expect(page.getByRole("link", { name: "Williamson County Maps" })).toHaveAttribute("href", "https://www.wilcotx.gov/190/Maps");
  await expect(page.getByRole("link", { name: "Round Rock City Council" })).toHaveAttribute("href", "https://www.roundrocktexas.gov/city-about-round-rock/city-council/");
  await expect(page.getByRole("link", { name: "Williamson County Elections" })).toHaveAttribute("href", "https://www.wilcotx.gov/elections");
  await expect(page.getByRole("link", { name: "City of Round Rock Elections" })).toHaveAttribute("href", "https://www.roundrocktexas.gov/city-departments/administration/city-clerk/elections-elecciones/");
  expect(page.url()).not.toContain("78664");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Cameron County / Brownsville ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "78520": {
            split: false,
            districts: [{ state: "TX", district: 34, share: 1 }],
            counties: [{ fips: "48061", name: "Cameron County", land_share: 1 }],
            places: [{ fips: "4810768", name: "Brownsville city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48061": { kind: "county", fips: "48061", slug: "cameron", name: "Cameron County", lookup_url: "https://www.cameroncountytx.gov/elections/index.php/maps/", lookup_label: "Cameron County District Maps", lookup_heading: "Official Cameron County precinct lookup", offices: [{ office: "Cameron County Elections", url: "https://www.cameroncountytx.gov/elections/" }] },
          "4810768": { kind: "place", fips: "4810768", slug: "brownsville", name: "City of Brownsville", lookup_url: "https://www.brownsvilletx.gov/808/Electoral-District-Map", lookup_label: "Electoral District Map", lookup_heading: "Official Brownsville commission district lookup", offices: [{ office: "City of Brownsville Elections", url: "https://www.brownsvilletx.gov/2458/Elections-Resources" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48061": { fips: "48061", slug: "cameron", kind: "county", name: "Cameron County" },
          "4810768": { fips: "4810768", slug: "brownsville", kind: "place", name: "City of Brownsville" },
        },
        officials: [
          { slug: "tx-cameron-county-judge", name: "County Judge Example", office: "Cameron County Judge", jurisdiction: "cameron", county_fips: "48061", scope: "countywide" },
          { slug: "tx-brownsville-mayor", name: "Mayor Example", office: "Mayor of Brownsville", jurisdiction: "brownsville", place_fips: "4810768", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("78520");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local Officials & Elections" })).toBeVisible();
  await expect(page.getByText("County: Cameron County")).toBeVisible();
  await expect(page.getByText("Place: City of Brownsville")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-cameron-county-judge");
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-brownsville-mayor");
  await expect(page.getByRole("link", { name: "Cameron County District Maps" })).toHaveAttribute("href", "https://www.cameroncountytx.gov/elections/index.php/maps/");
  await expect(page.getByRole("link", { name: "Electoral District Map" })).toHaveAttribute("href", "https://www.brownsvilletx.gov/808/Electoral-District-Map");
  await expect(page.getByRole("link", { name: "Cameron County Elections" })).toHaveAttribute("href", "https://www.cameroncountytx.gov/elections/");
  await expect(page.getByRole("link", { name: "City of Brownsville Elections" })).toHaveAttribute("href", "https://www.brownsvilletx.gov/2458/Elections-Resources");
  expect(page.url()).not.toContain("78520");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Brazoria County ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "77515": {
            split: false,
            districts: [{ state: "TX", district: 14, share: 1 }],
            counties: [{ fips: "48039", name: "Brazoria County", land_share: 1 }],
            places: [],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48039": { kind: "county", fips: "48039", slug: "brazoria", name: "Brazoria County", lookup_url: "https://www.brazoriacountytx.gov/government/commissioners_court/index.php", lookup_label: "Brazoria County Commissioners Court", lookup_heading: "Official Brazoria County precinct lookup", offices: [{ office: "Brazoria County", url: "https://www.brazoriacountytx.gov/" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "48039": { fips: "48039", slug: "brazoria", kind: "county", name: "Brazoria County" },
        },
        officials: [
          { slug: "tx-brazoria-county-judge", name: "County Judge Example", office: "Brazoria County Judge", jurisdiction: "brazoria", county_fips: "48039", scope: "countywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("77515");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByText("County: Brazoria County")).toBeVisible();
  await expect(page.getByRole("link", { name: "County Judge Example" })).toHaveAttribute("href", "/p/tx-brazoria-county-judge");
  await expect(page.getByRole("link", { name: "Brazoria County Commissioners Court" })).toHaveAttribute("href", "https://www.brazoriacountytx.gov/government/commissioners_court/index.php");
  expect(page.url()).not.toContain("77515");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("Garland ZIP lookup shows local officials and keeps the ZIP out of the URL", async ({ page }) => {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "75040": {
            split: false,
            districts: [{ state: "TX", district: 32, share: 1 }],
            counties: [{ fips: "48113", name: "Dallas County", land_share: 1 }],
            places: [{ fips: "4829000", name: "Garland city", land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "4829000": { kind: "place", fips: "4829000", slug: "garland", name: "City of Garland", lookup_url: "https://www.garlandtx.gov/758/City-Council", lookup_label: "City Council", lookup_heading: "Official Garland council lookup", offices: [{ office: "City of Garland Elections", url: "https://www.garlandtx.gov/elections" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, legislators: [], vacant: { sldu: [], sldl: [] } }) });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          "4829000": { fips: "4829000", slug: "garland", kind: "place", name: "City of Garland" },
        },
        officials: [
          { slug: "tx-garland-mayor", name: "Mayor Example", office: "Mayor of Garland", jurisdiction: "garland", place_fips: "4829000", scope: "citywide" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("75040");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByText("Place: City of Garland")).toBeVisible();
  await expect(page.getByRole("link", { name: "Mayor Example" })).toHaveAttribute("href", "/p/tx-garland-mayor");
  await expect(page.getByRole("link", { name: "City Council" })).toHaveAttribute("href", "https://www.garlandtx.gov/758/City-Council");
  expect(page.url()).not.toContain("75040");
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
});

test("a Houston local official profile degrades when the snapshot is absent", async ({ page }) => {
  const response = await page.goto("/p/tx-houston-mayor");
  expect(response?.status()).toBe(404);
  await expect(page.locator(".field-app")).toBeVisible();
});

test("home intro describes Politidex from official records", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/Catalog · \d+ entries/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "A field guide to U.S. federal officials" })).toBeVisible();
  await expect(page.getByText("Politidex is a free, nonpartisan public-record field guide to current members of Congress and executive officeholders.")).toBeVisible();
  await expect(page.getByText("Every published fact links to its primary source.")).toBeVisible();
});

async function ensureHomeCatalogGrid(page: import("@playwright/test").Page) {
  await page.goto("/");
  if (await page.locator("#grid .card").count()) return;
  await page.evaluate(() => {
    const main = document.querySelector("#main");
    main?.querySelector(".na")?.remove();
    const grid = document.createElement("div");
    grid.className = "grid";
    grid.id = "grid";
    const labels = [
      ["Alexandria Example-Longname", "House · CA · Democratic"],
      ["Blair Sample", "Senate · TX · Republican"],
      ["Casey Placeholder", "Executive"],
      ["Drew Catalog", "House · NY · Democratic"],
      ["Eden Record", "Senate · WA · Independent"],
    ];
    for (let i = 0; i < 10; i++) {
      const [name, meta] = labels[i % labels.length];
      const card = document.createElement("a");
      card.className = "card";
      card.href = "/p/example-" + i;
      card.innerHTML = `
        <div class="card-top"><span class="num">No. 00${i}</span><span class="party-mark">Democratic</span></div>
        <div class="plate"><div class="plate-bg"></div><div class="plate-ph">AE</div></div>
        <div class="card-body">
          <h2>${name}</h2>
          <p class="card-compact-meta"><span>${meta}</span></p>
          <p class="meta">House · Representative · California-12 · Democratic</p>
          <div class="badges"><span class="badge">Appropriations</span><span class="badge">Judiciary</span></div>
        </div>`;
      grid.appendChild(card);
    }
    main?.appendChild(grid);
  });
}

for (const width of [375, 390, 430]) {
  test.describe(`home catalog mobile ${width}`, () => {
    test.use({ viewport: { width, height: 812 } });
    test(`catalog grid uses five columns at ${width}px`, async ({ page }) => {
      await ensureHomeCatalogGrid(page);
      await expect(page.locator("#grid")).toBeVisible();
      const columns = await page.locator("#grid").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").filter(Boolean).length);
      expect(columns).toBe(5);
      await expect(page.locator("#grid .card").first()).toBeVisible();
      await expect(page.locator("#grid .meta").first()).toBeHidden();
      const badges = page.locator("#grid .badges");
      if (await badges.count()) await expect(badges.first()).toBeHidden();
      const firstName = (await page.locator("#grid .card h2").first().innerText()).trim();
      await expect(page.getByRole("link", { name: new RegExp(firstName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  });
}

test("home catalog stays within a desktop viewport", async ({ page }) => {
  await ensureHomeCatalogGrid(page);
  const columns = await page.locator("#grid").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").filter(Boolean).length);
  expect(columns).toBe(4);
  await expect(page.locator("#grid .meta").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Senate" })).toBeVisible();
  await expect(page.locator("#state-filter")).toBeVisible();
  await expect(page.locator("#committee-filter")).toBeVisible();
  await expect(page.locator(".filter-toggle")).toBeHidden();
  await expectNoHorizontalOverflow(page);
});

test("header sign-in opens the magic-link form", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("dialog", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Sign-in is not available yet")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Sign in" }).getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
});

test("corrections accepts a profile page hint", async ({ page }) => {
  await page.goto("/corrections?page=%2Fp%2Fada-example&official=Ada%20Example");
  await expect(page.locator("#reply-page")).toHaveValue("Ada Example — /p/ada-example");
});

test("desktop More opens a menu instead of the more page", async ({ page }) => {
  await page.goto("/");
  const more = page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "More" });
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(more).toHaveAttribute("aria-haspopup", "menu");
  const menu = page.getByRole("menu", { name: "More" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "About" })).toHaveAttribute("href", "/about");
  await expect(menu.getByRole("menuitem", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  await expect(menu.getByRole("menuitem", { name: "Connections" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu", { name: "More" })).toBeVisible();
  await page.keyboard.press("Escape");
  await more.focus();
  await page.keyboard.press(" ");
  await expect(page.getByRole("menu", { name: "More" })).toBeVisible();
  await page.locator("h1").click();
  await expect(page.getByRole("menu", { name: "More" })).toHaveCount(0);
  await more.click();
  await page.getByRole("menuitem", { name: "About" }).click();
  await expect(page).toHaveURL("/about");
  await expect(page.getByRole("menu", { name: "More" })).toHaveCount(0);
});

test("the more page stays available", async ({ page }) => {
  const response = await page.goto("/more");
  expect(response?.status()).toBeLessThan(400);
  await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
  await expect(page.getByRole("list").getByRole("link", { name: "About" })).toBeVisible();
  await expect(page.getByRole("list").getByRole("link", { name: "Connections" })).toHaveCount(0);
});

test.describe("mobile more tab", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("More still opens the more page", async ({ page }) => {
    await page.goto("/");
    const more = page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "More" });
    await expect(more).toHaveAttribute("href", "/more");
    await more.click();
    await expect(page).toHaveURL("/more");
  });
});

async function firstProfilePath(page: Page) {
  await page.goto("/");
  const cards = page.locator('a.card[href^="/p/"]');
  if (await cards.count()) return cards.first().getAttribute("href");
  return null;
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    htmlScroll: document.documentElement.scrollWidth,
    bodyScroll: document.body.scrollWidth,
  }));
  expect(metrics.htmlScroll, "documentElement.scrollWidth").toBeLessThanOrEqual(metrics.innerWidth);
  expect(metrics.bodyScroll, "body.scrollWidth").toBeLessThanOrEqual(metrics.innerWidth);
}

test.describe("mobile profile categories", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("profile tabs stay within a 375px viewport", async ({ page }) => {
    const path = await firstProfilePath(page);
    test.skip(!path, "profile pages are absent when the catalog snapshot is off");
    const response = await page.goto(path!);
    expect(response?.status()).toBeLessThan(400);
    await expect(page.locator(".profile-tablist")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".profile-header-summary")).toBeVisible();
    await expect(page.getByRole("button", { name: "Compare" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const tabs = page.locator('.profile-tablist [role="tab"]');
    const count = await tabs.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const tab = tabs.nth(i);
      const label = (await tab.innerText()).trim();
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await page.waitForTimeout(400);
      await expectNoHorizontalOverflow(page);
      if (/givers|give/i.test(label) && await page.locator("#backers").count()) {
        await expect(page.getByRole("heading", { name: "Top Reported Backers & Lobbying Ties" })).toBeVisible();
      }
      if (/^path$/i.test(label)) {
        await expect(page.locator("#profile-panel-path")).toBeVisible();
      }
    }

    await page.getByRole("button", { name: "Compare" }).click();
    await expect(page.getByLabel("Compare with another official")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto(path! + "#sources");
    await expect(page.getByRole("tab", { name: "Sources" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("link", { name: "Report an error / Request a correction" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});

for (const width of [375, 390, 430]) {
  test.describe(`organization profile mobile ${width}`, () => {
    test.use({ viewport: { width, height: 812 } });
    test(`org profile chrome stays within ${width}px`, async ({ page }) => {
      const response = await page.goto("/about");
      expect(response?.status()).toBeLessThan(400);
      await expect(page.locator(".field-app")).toBeVisible();
      await page.evaluate(() => {
        const main = document.querySelector("#main");
        if (!main) return;
        const article = document.createElement("article");
        article.className = "org-profile";
        article.setAttribute("data-org-profile", "");
        article.innerHTML = `
          <header class="org-profile-header">
            <div class="org-badges"><span class="org-badge">Super PAC (Independent Expenditure-Only)</span></div>
            <h1 class="org-profile-name">NO GOING BACK PAC INC. WITH A VERY LONG FILING NAME FOR OVERFLOW CHECKS</h1>
            <p class="org-summary" data-org-desc="">FEC committee type: Independent expenditure-only (Super PACs). Designation: Unauthorized.</p>
            <dl class="org-stats"><div class="org-stat"><dt>FEC committee ID</dt><dd>C00960435</dd></div></dl>
          </header>
          <nav class="org-tabs" aria-label="Organization profile sections">
            <a href="#overview">Overview / Filing Profile</a>
            <a href="#recipients">Recipients / Politicians Backed</a>
            <a href="#lobbying">Lobbying &amp; Issues</a>
            <a href="#connections">Connections</a>
            <a href="#sources">Sources / Report an Error</a>
          </nav>
          <section class="profile-section org-section" id="overview"><h2 class="funnel-heading">Overview / Filing Profile</h2></section>
        `;
        main.appendChild(article);
      });
      await expect(page.locator("[data-org-profile]")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Organization profile sections" }).getByRole("link", { name: "Overview / Filing Profile" })).toBeVisible();
      await page.getByRole("navigation", { name: "Organization profile sections" }).getByRole("link", { name: "Sources / Report an Error" }).click();
      await expectNoHorizontalOverflow(page);
    });
  });
}

test("a published organization profile exposes filing tabs when data pages exist", async ({ page }) => {
  const response = await page.goto("/org/fec-c00960435");
  if (response?.status() === 404) {
    expect(response.status()).toBe(404);
    return;
  }
  expect(response?.status()).toBeLessThan(400);
  await expect(page.locator("[data-org-profile]")).toBeVisible();
  await expect(page.locator("[data-org-desc]")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Organization profile sections" })).toBeVisible();
  await page.getByRole("navigation", { name: "Organization profile sections" }).getByRole("link", { name: "Recipients / Politicians Backed" }).click();
  await expect(page.locator("#recipients")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await expectNoHorizontalOverflow(page);
});

async function ensureEntryLayout(page: Page) {
  const path = await firstProfilePath(page);
  if (path) {
    const response = await page.goto(path);
    expect(response?.status()).toBeLessThan(400);
    await expect(page.locator("#entry-screens")).toBeVisible();
    return path;
  }
  await page.goto("/");
  await page.evaluate(() => {
    const app = document.querySelector(".field-app");
    app?.setAttribute("data-page", "entry");
    const host = document.querySelector(".screens-index") || document.querySelector("#main");
    if (!host) return;
    host.className = "";
    host.innerHTML = `
      <div id="main" tabindex="-1">
        <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Browse</a></li><li><span aria-current="page">Alexandria Example-Longname</span></li></ol></nav>
        <div class="screens-entry" id="entry-screens">
          <section class="lcd lcd-portrait" id="overview">
            <div class="lcd-body">
              <div class="plate"><div class="plate-bg"></div><div class="plate-ph">AE</div></div>
              <p class="caption">Official portrait <a class="cite" href="https://www.congress.gov">source</a> <span class="cite">retrieved 2026-11-11</span></p>
              <div class="entry-copy-id">
                <p class="boot-status is-ready" id="boot-status">Entry loaded</p>
                <div class="entry-id"><span class="num">No. 032</span><span class="party-mark">Democratic</span></div>
                <h1 class="page-title">Alexandria Example-Longname</h1>
                <p class="species"><span data-fact="">U.S. Senator<span class="fact-source"><a class="cite" href="https://www.congress.gov">[source]</a> <span class="cite">retrieved 2026-11-11</span></span></span> · <span data-fact="">California<span class="fact-source"><a class="cite" href="https://www.congress.gov">[source]</a> <span class="cite">retrieved 2026-11-11</span></span></span></p>
                <p class="meta"><span data-fact="">Democratic<span class="fact-source"><a class="cite" href="https://www.congress.gov">[source]</a> <span class="cite">retrieved 2026-11-11</span></span></span></p>
                <div class="badges">
                  <span class="badge-fact" data-fact=""><span class="badge">Committee on Agriculture, Nutrition, and Forestry</span><span class="fact-source"><a class="cite" href="https://www.congress.gov">[source]</a> <span class="cite">retrieved 2026-11-17</span></span></span>
                  <span class="badge-fact" data-fact=""><span class="badge">Committee on Environment and Public Works</span><span class="fact-source"><a class="cite" href="https://www.congress.gov">[source]</a> <span class="cite">retrieved 2026-11-17</span></span></span>
                  <span class="badge-fact" data-fact=""><span class="badge">Committee on the Judiciary</span><span class="fact-source"><a class="cite" href="https://www.congress.gov">[source]</a> <span class="cite">retrieved 2026-11-17</span></span></span>
                  <span class="badge-fact" data-fact=""><span class="badge">Committee on Small Business and Entrepreneurship</span><span class="fact-source"><a class="cite" href="https://www.congress.gov">[source]</a> <span class="cite">retrieved 2026-11-17</span></span></span>
                </div>
                <p class="meta">Terms served: 14 terms <a class="cite" href="https://www.congress.gov">source</a> <span class="cite">retrieved 2026-11-17</span></p>
                <p class="meta">Current-cycle receipts: $10,403,472 <span class="fact-source"><a class="cite" href="https://www.fec.gov">[source]</a> <span class="cite">retrieved 2026-11-17</span></span></p>
                <p class="profile-summary profile-header-summary">Alexandria Example-Longname is listed as U.S. Senator for California. Party: Democratic. Terms served: 14 terms. Current-cycle receipts: $10,403,472.</p>
              </div>
            </div>
          </section>
          <div class="profile-funnel">
            <div class="profile-tabs" data-tabs-ready="true">
              <div class="profile-tablist" role="tablist" aria-label="Profile categories">
                <button type="button" role="tab" id="profile-tab-record" aria-selected="true">Record</button>
                <button type="button" role="tab" id="profile-tab-givers" aria-selected="false">Givers</button>
                <button type="button" role="tab" id="profile-tab-sources" aria-selected="false">Sources</button>
              </div>
              <div class="profile-panel" role="tabpanel" id="profile-panel-record">
                <section class="profile-section"><h2>Role-relevant Record</h2><p class="hint">Raw counts and dollar amounts.</p><div style="height: 2200px">Long record body for scroll checks.</div></section>
              </div>
            </div>
          </div>
        </div>
      </div>`;
  });
  await expect(page.locator("#entry-screens")).toBeVisible();
  return null;
}

for (const viewport of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
  test.describe(`desktop profile ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });
    test(`desktop profile scrolls with the page at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await ensureEntryLayout(page);
      const screens = page.locator("#entry-screens");
      await expect(screens).toBeVisible();
      const trap = await screens.evaluate((node) => {
        const style = getComputedStyle(node);
        const device = document.querySelector(".field-app[data-page='entry'] .device");
        const deviceStyle = device ? getComputedStyle(device) : null;
        return {
          overflowY: style.overflowY,
          clientHeight: node.clientHeight,
          scrollHeight: node.scrollHeight,
          deviceMaxHeight: deviceStyle?.maxHeight || "",
          deviceHeight: device ? device.getBoundingClientRect().height : 0,
        };
      });
      expect(trap.overflowY === "auto" && trap.clientHeight < 560 && trap.scrollHeight > trap.clientHeight + 200).toBe(false);
      expect(trap.deviceMaxHeight === "none" || trap.deviceHeight > viewport.height - 8).toBe(true);

      const portrait = page.locator("#overview .plate");
      const name = page.locator("#overview h1, #overview .page-title").first();
      await expect(portrait).toBeVisible();
      await expect(name).toBeVisible();
      const portraitBox = await portrait.boundingBox();
      const nameBox = await name.boundingBox();
      expect(portraitBox && nameBox).toBeTruthy();
      expect(nameBox!.y).toBeGreaterThan(portraitBox!.y + portraitBox!.height - 2);
      expect(nameBox!.y).toBeLessThan(viewport.height);
      expect(nameBox!.y + nameBox!.height).toBeLessThanOrEqual(viewport.height + 1);
      await expect(page.locator("#overview .species, #overview .meta").first()).toBeVisible();
      const overviewHeight = await page.locator("#overview").evaluate((node) => node.getBoundingClientRect().height);
      expect(overviewHeight).toBeLessThan(980);
      await expect(page.locator("#overview a.cite, #overview .cite").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  });
}

test.describe("mobile profile starts at the portrait", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("mobile profile loads at the top with the portrait visible", async ({ page }) => {
    await ensureEntryLayout(page);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const portrait = page.locator("#overview .plate");
    await expect(portrait).toBeVisible();
    const box = await portrait.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeLessThan(844);
    await expectNoHorizontalOverflow(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const clearance = await page.evaluate(() => {
      const nav = document.querySelector("nav.primary-nav");
      const main = document.querySelector("#main");
      if (!nav || !main) return 0;
      const navBox = nav.getBoundingClientRect();
      const lastNode = [...main.querySelectorAll("p, button, a, h1, h2")].at(-1);
      if (!lastNode) return 0;
      return navBox.top - lastNode.getBoundingClientRect().bottom;
    });
    expect(clearance).toBeGreaterThanOrEqual(0);
  });
});

test("profile tabs center horizontally without scrolling the window", async () => {
  const source = readFileSync("components/ProfileCategoryTabs.tsx", "utf8");
  expect(source).not.toContain('scrollIntoView({ inline: "nearest", block: "nearest" })');
  expect(source).toContain("list.scrollLeft");
});

test.describe("mobile home catalog above the fold", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("mobile home keeps five columns and shows catalog cards above the fold", async ({ page }) => {
    await ensureHomeCatalogGrid(page);
    await expect(page.getByRole("heading", { name: "A field guide to U.S. federal officials" })).toBeVisible();
    await expect(page.getByText("Politidex is a free, nonpartisan public-record field guide to current members of Congress and executive officeholders.")).toBeVisible();
    await expect(page.locator("#name-filter")).toBeVisible();
    await expect(page.locator(".filter-toggle")).toBeVisible();
    await expect(page.locator("#filter-more")).not.toHaveJSProperty("open", true);
    await expect(page.locator("#state-filter")).toBeHidden();
    await expect(page.locator("#name-filter")).toBeVisible();
    await expect(page.locator("#zip-lookup-go")).toBeVisible();
    const columns = await page.locator("#grid").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").filter(Boolean).length);
    expect(columns).toBe(5);
    const card = page.locator("#grid .card").first();
    await expect(card).toBeVisible();
    const cardBox = await card.boundingBox();
    const navBox = await page.getByRole("navigation", { name: "Primary" }).boundingBox();
    expect(cardBox && navBox).toBeTruthy();
    expect(cardBox!.y).toBeLessThan(navBox!.y);
    expect(cardBox!.y + Math.min(cardBox!.height, 24)).toBeLessThan(navBox!.y);
    await expectNoHorizontalOverflow(page);
    await page.locator(".filter-toggle").click();
    await expect(page.locator("#filter-more")).toHaveJSProperty("open", true);
    await expect(page.locator("#state-filter")).toBeVisible();
    await expect(page.locator("#name-filter")).toBeVisible();
    await page.getByRole("button", { name: "Senate" }).click();
    await expect(page.locator("#filter-count")).toHaveText("1");
    await expectNoHorizontalOverflow(page);
  });
});

async function mockHoustonZipLookup(page: Page, gate?: Promise<void>) {
  const wait = async () => { if (gate) await gate; };
  await page.route("**/api/geo/zip-districts", async (route) => {
    await wait();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          "77008": {
            split: true,
            districts: [
              { state: "TX", district: 18, share: 0.51 },
              { state: "TX", district: 7, share: 0.49 },
            ],
            sldu: [{ state: "TX", district: 15, label: "TX-SD-15", share: 1 }],
            sldl: [
              { state: "TX", district: 145, label: "TX-HD-145", share: 0.65 },
              { state: "TX", district: 134, label: "TX-HD-134", share: 0.35 },
            ],
            counties: [{ fips: "48201", name: "Harris County", land_share: 1 }],
            places: [{ fips: "4835000", name: "Houston city", land_share: 1 }],
          },
          "85033": {
            split: true,
            districts: [
              { state: "AZ", district: 9, share: 0.6 },
              { state: "AZ", district: 8, share: 0.4 },
            ],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await wait();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          "48201": { kind: "county", fips: "48201", slug: "harris", name: "Harris County", lookup_url: "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts", lookup_label: "Harris County Commissioner Court Precincts", lookup_heading: "Official Harris County precinct lookup", offices: [{ office: "Harris County Clerk Elections", url: "https://www.harrisvotes.com/" }] },
          "4835000": { kind: "place", fips: "4835000", slug: "houston", name: "City of Houston", lookup_url: "https://www.houstontx.gov/council/whoismycm.html", lookup_label: "Who Is My Council Member?", lookup_heading: "Official Houston council lookup", offices: [{ office: "City of Houston City Secretary / Elections", url: "https://www.houstontx.gov/citysec/" }] },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await wait();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [] }) });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await wait();
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present: true, candidates: [] }) });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await wait();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        legislators: [
          { slug: "tx-sen-15", name: "Molly Cook", chamber: "senate", district: 15, party: "Democratic" },
          { slug: "tx-rep-134", name: "Ann Johnson", chamber: "house", district: 134, party: "Democratic" },
          { slug: "tx-rep-145", name: "Christina Morales", chamber: "house", district: 145, party: "Democratic" },
        ],
        vacant: { sldu: [14], sldl: [1, 93, 96, 98] },
      }),
    });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await wait();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        officials: [
          { slug: "tx-harris-county-judge", name: "Lina Hidalgo", office: "Harris County Judge", jurisdiction: "harris", county_fips: "48201", scope: "countywide" },
          { slug: "tx-houston-mayor", name: "John Whitmire", office: "Mayor of Houston", jurisdiction: "houston", place_fips: "4835000", scope: "citywide" },
        ],
      }),
    });
  });
}

test("ZIP lookup queued before district files load finishes after the files arrive", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await mockHoustonZipLookup(page, gate);
  await page.goto("/");
  await page.locator("#name-filter").fill("77008");
  await page.locator("#name-filter").press("Enter");
  await expect(page.locator("#zip-lookup-status")).toContainText("Loading district files");
  await expect(page.locator("#zip-lookup-results")).toHaveCount(0);
  expect(page.url()).not.toContain("77008");
  release();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  await expect(page.locator("#zip-state-legislature")).toBeVisible();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByText("TX-SD-15")).toBeVisible();
  await expect(page.locator("#zip-lookup-status")).not.toContainText("Loading district files");
  expect(page.url()).not.toContain("77008");
});

test("typing a new ZIP while district files load is not overwritten by localStorage", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.addInitScript(() => { localStorage.setItem("politidex.zip", "85033"); });
  await mockHoustonZipLookup(page, gate);
  await page.goto("/");
  await page.locator("#name-filter").fill("77008");
  await expect(page.locator("#zip-lookup-loading")).toBeVisible();
  release();
  await expect(page.locator("#zip-lookup-loading")).toHaveCount(0);
  await expect(page.locator("#name-filter")).toHaveValue("77008");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  await expect(page.getByText("TX-18")).toBeVisible();
  expect(page.url()).not.toContain("77008");
  expect(page.url()).not.toContain("85033");
});

test.describe("mobile ZIP lookup", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("ZIP lookup is visible, keeps a 44px target, survives Go/Enter, and reveals results", async ({ page }) => {
    await mockHoustonZipLookup(page);
    await page.goto("/");
    await expect(page.locator("#filter-more")).not.toHaveJSProperty("open", true);
    const zip = page.locator("#name-filter");
    const go = page.locator("#zip-lookup-go");
    await expect(zip).toBeVisible();
    await expect(go).toBeVisible();
    const zipBox = await zip.boundingBox();
    const goBox = await go.boundingBox();
    expect(zipBox && goBox).toBeTruthy();
    expect(zipBox!.height).toBeGreaterThanOrEqual(44);
    expect(goBox!.height).toBeGreaterThanOrEqual(44);
    expect(zipBox!.y).toBeLessThan(844);
    await zip.fill("77008");
    await zip.press("Enter");
    await expect(page.locator("#zip-lookup-results")).toBeVisible();
    expect(page.url()).not.toContain("77008");
    expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
    expect(new URL(page.url()).searchParams.get("q")).toBeNull();
    const results = page.locator("#zip-lookup");
    await expect(results).toBeVisible();
    const resultsBox = await results.boundingBox();
    expect(resultsBox).toBeTruthy();
    expect(resultsBox!.y).toBeLessThan(844);
    await expect(page.locator("#zip-state-legislature")).toBeVisible();
    await expect(page.locator("#zip-local-officials")).toBeVisible();
    await expect(page.locator("#zip-federal")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Federal", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "State", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Local", exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});

type GroupedZipCase = {
  zip: string;
  district: { state: string; district: number; share: number };
  sldu: { state: string; district: number; label: string; share: number };
  sldl: { state: string; district: number; label: string; share: number };
  county: { fips: string; name: string; slug: string };
  place: { fips: string; name: string; slug: string };
  senator: { slug: string; name: string };
  house: { slug: string; name: string };
  stateSenator: { slug: string; name: string };
  stateRep: { slug: string; name: string };
  countyOfficial: { slug: string; name: string; office: string };
  cityOfficial: { slug: string; name: string; office: string };
  lookupLabel: string;
  lookupUrl: string;
  electionLabel: string;
  electionUrl: string;
};

const groupedZipCases: GroupedZipCase[] = [
  {
    zip: "77008",
    district: { state: "TX", district: 18, share: 1 },
    sldu: { state: "TX", district: 15, label: "TX-SD-15", share: 1 },
    sldl: { state: "TX", district: 145, label: "TX-HD-145", share: 1 },
    county: { fips: "48201", name: "Harris County", slug: "harris" },
    place: { fips: "4835000", name: "City of Houston", slug: "houston" },
    senator: { slug: "tx-senate-example", name: "Senate Example" },
    house: { slug: "tx-house-18", name: "House Eighteen" },
    stateSenator: { slug: "tx-sen-15", name: "Molly Cook" },
    stateRep: { slug: "tx-rep-145", name: "Christina Morales" },
    countyOfficial: { slug: "tx-harris-county-judge", name: "Lina Hidalgo", office: "Harris County Judge" },
    cityOfficial: { slug: "tx-houston-mayor", name: "John Whitmire", office: "Mayor of Houston" },
    lookupLabel: "Who Is My Council Member?",
    lookupUrl: "https://www.houstontx.gov/council/whoismycm.html",
    electionLabel: "Harris County Elections",
    electionUrl: "https://example.invalid/harris-elections",
  },
  {
    zip: "78701",
    district: { state: "TX", district: 37, share: 1 },
    sldu: { state: "TX", district: 14, label: "TX-SD-14", share: 1 },
    sldl: { state: "TX", district: 49, label: "TX-HD-49", share: 1 },
    county: { fips: "48453", name: "Travis County", slug: "travis" },
    place: { fips: "4805000", name: "City of Austin", slug: "austin" },
    senator: { slug: "tx-senate-example", name: "Senate Example" },
    house: { slug: "tx-house-37", name: "House Thirty Seven" },
    stateSenator: { slug: "tx-sen-14", name: "State Senate Example" },
    stateRep: { slug: "tx-rep-49", name: "State House Example" },
    countyOfficial: { slug: "tx-travis-county-judge", name: "County Judge Example", office: "Travis County Judge" },
    cityOfficial: { slug: "tx-austin-mayor", name: "Mayor Example", office: "Mayor of Austin" },
    lookupLabel: "City Council District Map",
    lookupUrl: "https://www.austintexas.gov/council/district-map",
    electionLabel: "Travis County Elections",
    electionUrl: "https://example.invalid/travis-elections",
  },
  {
    zip: "75201",
    district: { state: "TX", district: 30, share: 1 },
    sldu: { state: "TX", district: 23, label: "TX-SD-23", share: 1 },
    sldl: { state: "TX", district: 100, label: "TX-HD-100", share: 1 },
    county: { fips: "48113", name: "Dallas County", slug: "dallas-county" },
    place: { fips: "4819000", name: "City of Dallas", slug: "dallas" },
    senator: { slug: "tx-senate-example", name: "Senate Example" },
    house: { slug: "tx-house-30", name: "House Thirty" },
    stateSenator: { slug: "tx-sen-23", name: "State Senate Example" },
    stateRep: { slug: "tx-rep-100", name: "State House Example" },
    countyOfficial: { slug: "tx-dallas-county-county-judge", name: "County Judge Example", office: "Dallas County Judge" },
    cityOfficial: { slug: "tx-dallas-mayor", name: "Mayor Example", office: "Mayor of Dallas" },
    lookupLabel: "Who is My Commissioner?",
    lookupUrl: "https://www.dallascounty.org/government/comcrt/whois.php",
    electionLabel: "Dallas County Elections Department",
    electionUrl: "https://www.dallascountyvotes.org/",
  },
];

async function mockGroupedZipLookup(page: Page, row: GroupedZipCase) {
  await page.route("**/api/geo/zip-districts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        zips: {
          [row.zip]: {
            split: false,
            districts: [row.district],
            sldu: [row.sldu],
            sldl: [row.sldl],
            counties: [{ fips: row.county.fips, name: row.county.name, land_share: 1 }],
            places: [{ fips: row.place.fips, name: row.place.name.replace("City of ", "") + (row.place.name.startsWith("City of ") ? " city" : ""), land_share: 1 }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/election-offices", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        offices: { TX: { name: "Texas", office: "Elections Division, Office of the Secretary of State", election_url: "https://www.sos.texas.gov/elections", address_lookup_url: "https://www.sos.texas.gov/elections", vote_gov_url: "https://vote.gov/" } },
        local_offices: {
          [row.county.fips]: {
            kind: "county",
            fips: row.county.fips,
            slug: row.county.slug,
            name: row.county.name,
            lookup_url: row.zip === "75201" ? row.lookupUrl : "https://example.invalid/" + row.county.slug + "-lookup",
            lookup_label: row.zip === "75201" ? row.lookupLabel : row.county.name + " lookup",
            offices: [{ office: row.zip === "75201" ? row.electionLabel : row.county.name + " Elections", url: row.zip === "75201" ? row.electionUrl : "https://example.invalid/" + row.county.slug + "-elections" }],
          },
          [row.place.fips]: {
            kind: "place",
            fips: row.place.fips,
            slug: row.place.slug,
            name: row.place.name,
            lookup_url: row.zip === "75201" ? "https://dallascityhall.com/government/citysecretary/elections/Pages/MAPS.aspx" : row.lookupUrl,
            lookup_label: row.zip === "75201" ? "City Council District Map" : row.lookupLabel,
            offices: [{ office: row.zip === "77008" ? "City of Houston City Secretary / Elections" : row.place.name + " Elections", url: row.zip === "77008" ? "https://www.houstontx.gov/citysec/" : "https://example.invalid/" + row.place.slug + "-elections" }],
          },
        },
      }),
    });
  });
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        members: [
          { slug: row.house.slug, name: row.house.name, chamber: "house", state: "TX", district: row.district.district, party: "Democratic" },
          { slug: row.senator.slug, name: row.senator.name, chamber: "senate", state: "TX", district: null, party: "Republican" },
        ],
      }),
    });
  });
  await page.route("**/api/geo/candidates", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        candidates: [
          { slug: "fec-h6tx00018", name: "CANDIDATE, EXAMPLE", office: "House", state: "TX", district: row.district.district, election_year: 2028, party: "DEM", filing_label: "FEC filing, not certified ballot access" },
        ],
      }),
    });
  });
  await page.route("**/api/geo/state-legislators", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        legislators: [
          { slug: row.stateSenator.slug, name: row.stateSenator.name, chamber: "senate", district: row.sldu.district, party: "Democratic" },
          { slug: row.stateRep.slug, name: row.stateRep.name, chamber: "house", district: row.sldl.district, party: "Democratic" },
        ],
        vacant: { sldu: [], sldl: [] },
      }),
    });
  });
  await page.route("**/api/geo/local-officials", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        present: true,
        jurisdictions: {
          [row.county.fips]: { fips: row.county.fips, slug: row.county.slug, kind: "county", name: row.county.name },
          [row.place.fips]: { fips: row.place.fips, slug: row.place.slug, kind: "place", name: row.place.name },
        },
        officials: [
          { slug: row.countyOfficial.slug, name: row.countyOfficial.name, office: row.countyOfficial.office, jurisdiction: row.county.slug, county_fips: row.county.fips, scope: "countywide" },
          { slug: row.cityOfficial.slug, name: row.cityOfficial.name, office: row.cityOfficial.office, jurisdiction: row.place.slug, place_fips: row.place.fips, scope: "citywide" },
        ],
      }),
    });
  });
}

async function expectGroupedZipCards(page: Page, row: GroupedZipCase) {
  const leaked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes(row.zip)) leaked.push(request.url());
  });
  await page.goto("/");
  await page.locator("#name-filter").fill(row.zip);
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  await expect(page.locator("#zip-federal")).toBeVisible();
  await expect(page.locator("#zip-state-legislature")).toBeVisible();
  await expect(page.locator("#zip-local-officials")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Federal", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "State", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Local", exact: true })).toBeVisible();
  await expect(page.locator("#zip-federal .zip-card-grid").first()).toBeVisible();
  await expect(page.locator("#zip-state-legislature .zip-card-grid").first()).toBeVisible();
  await expect(page.locator("#zip-local-officials .zip-card-grid").first()).toBeVisible();
  await expect(page.locator("#zip-federal a.zip-card[href='/p/" + row.senator.slug + "']")).toBeVisible();
  await expect(page.locator("#zip-federal a.zip-card[href='/p/" + row.house.slug + "']")).toBeVisible();
  await expect(page.locator("#zip-state-legislature a.zip-card[href='/p/" + row.stateSenator.slug + "']")).toBeVisible();
  await expect(page.locator("#zip-local-officials a.zip-card[href='/p/" + row.cityOfficial.slug + "']")).toBeVisible();
  const cards = page.locator("#zip-lookup-results a.zip-card");
  const cardCount = await cards.count();
  expect(cardCount).toBeGreaterThan(0);
  for (let i = 0; i < cardCount; i++) {
    const thumb = cards.nth(i).locator(".zip-card-thumb");
    await expect(thumb).toBeVisible();
    const img = thumb.locator("img");
    if (await img.count()) {
      await expect(img).toHaveAttribute("alt", "");
      await expect(img).toHaveAttribute("loading", "lazy");
      await expect(img).toHaveAttribute("decoding", "async");
      const src = await img.getAttribute("src");
      expect(src).toBeTruthy();
      expect(src!.startsWith("/portraits/") || /^https:\/\/([a-z0-9-]+\.)*(congress\.gov|whitehouse\.gov|usda\.gov|energy\.gov|doi\.gov|va\.gov)\//i.test(src!)).toBeTruthy();
    } else {
      await expect(thumb.locator(".zip-card-monogram")).toHaveAttribute("aria-hidden", "true");
    }
  }
  await expect(page.getByRole("link", { name: row.lookupLabel })).toHaveAttribute("href", row.lookupUrl);
  await expect(page.getByRole("link", { name: row.electionLabel })).toHaveAttribute("href", row.electionUrl);
  await expect(page.getByText("Split jurisdiction").first()).toBeVisible();
  await expect(page.getByText("FEC filing, not certified ballot access").first()).toBeVisible();
  const card = page.locator("#zip-lookup-results a.zip-card").first();
  const cardBox = await card.boundingBox();
  expect(cardBox).toBeTruthy();
  expect(cardBox!.height).toBeGreaterThanOrEqual(44);
  expect(page.url()).not.toContain(row.zip);
  expect(new URL(page.url()).searchParams.get("zip")).toBeNull();
  expect(leaked).toEqual([]);
  await expectNoHorizontalOverflow(page);
}

for (const row of groupedZipCases) {
  test("ZIP " + row.zip + " renders grouped Federal State Local Pokédex cards", async ({ page }) => {
    await mockGroupedZipLookup(page, row);
    await expectGroupedZipCards(page, row);
  });
}

const PIXEL_GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64");

test("ZIP cards show a verified portrait thumbnail and a monogram fallback without unverified image hosts", async ({ page }) => {
  const leaked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("77008")) leaked.push(request.url());
  });
  await page.route("https://www.congress.gov/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "image/gif", body: PIXEL_GIF });
  });
  await mockGroupedZipLookup(page, groupedZipCases[0]);
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        members: [
          { slug: "tx-house-18", name: "House Eighteen", chamber: "house", state: "TX", district: 18, party: "Democratic", portrait: { src: "https://www.congress.gov/img/member/example_200.jpg" } },
          { slug: "tx-senate-example", name: "Senate Example", chamber: "senate", state: "TX", district: null, party: "Republican", portrait: { src: "https://upload.wikimedia.org/wikipedia/commons/x.jpg" } },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("77008");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  const house = page.locator("#zip-federal a.zip-card[href='/p/tx-house-18']");
  await expect(house.locator(".zip-card-thumb img")).toHaveAttribute("src", "https://www.congress.gov/img/member/example_200.jpg");
  await expect(house.locator(".zip-card-thumb img")).toHaveAttribute("alt", "");
  await expect(house.locator(".zip-card-thumb img")).toHaveAttribute("loading", "lazy");
  await expect(house.locator(".zip-card-thumb img")).toHaveAttribute("decoding", "async");
  const senate = page.locator("#zip-federal a.zip-card[href='/p/tx-senate-example']");
  await expect(senate.locator(".zip-card-thumb img")).toHaveCount(0);
  await expect(senate.locator(".zip-card-monogram")).toHaveText("SE");
  await expect(senate.locator(".zip-card-monogram")).toHaveAttribute("aria-hidden", "true");
  const local = page.locator("#zip-local-officials a.zip-card[href='/p/tx-houston-mayor']");
  await expect(local.locator(".zip-card-thumb img")).toHaveCount(0);
  await expect(local.locator(".zip-card-monogram")).toHaveText("JW");
  const thumbs = page.locator("#zip-lookup-results .zip-card-thumb");
  const thumbCount = await thumbs.count();
  expect(thumbCount).toBeGreaterThan(3);
  const firstBox = await thumbs.first().boundingBox();
  expect(firstBox).toBeTruthy();
  for (let i = 0; i < thumbCount; i++) {
    const box = await thumbs.nth(i).boundingBox();
    expect(box).toBeTruthy();
    expect(Math.abs(box!.width - firstBox!.width)).toBeLessThan(1);
    expect(Math.abs(box!.height - firstBox!.height)).toBeLessThan(1);
  }
  const badImages = await page.locator("#zip-lookup-results img").evaluateAll((nodes) => nodes.map((node) => (node as HTMLImageElement).src).filter((src) => !src.startsWith("https://www.congress.gov/") && !src.includes("/portraits/")));
  expect(badImages).toEqual([]);
  expect(page.url()).not.toContain("77008");
  expect(leaked).toEqual([]);
});

test.describe("mobile grouped ZIP cards", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const row of groupedZipCases) {
    test("ZIP " + row.zip + " grouped cards stay readable at 390x844", async ({ page }) => {
      await mockGroupedZipLookup(page, row);
      await expectGroupedZipCards(page, row);
      const columns = await page.locator("#zip-federal .zip-card-grid").first().evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").filter(Boolean).length);
      expect(columns).toBeGreaterThanOrEqual(1);
      expect(columns).toBeLessThanOrEqual(2);
    });
  }
});

async function injectVotingRecordFixture(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    const app = document.querySelector(".field-app");
    app?.setAttribute("data-page", "entry");
    const host = document.querySelector("#main") || document.querySelector(".screens-index");
    if (!host) return;
    const section = document.createElement("section");
    section.className = "lcd profile-section";
    section.id = "voting-record";
    section.setAttribute("aria-labelledby", "voting-record-heading");
    section.innerHTML = `
      <h2 id="voting-record-heading">Voting record</h2>
      <h3>Recently listed roll calls</h3>
      <ul class="vote-list">
        <li>
          <span data-fact="">2026-12-21: Yea on house roll call 382 (On Motion to Suspend the Rules and Pass) — S 6088
            <span class="vote-plain" data-vote-plain="">Fast-track vote (requiring a two-thirds majority) to pass S. 6088, the Connected Vehicle Security Act, without floor amendments. <a class="vote-plain-source cite" href="https://www.congress.gov/bill/119th-congress/senate-bill/6088" rel="noopener noreferrer">Congress.gov</a></span>
          </span>
        </li>
        <li>
          <span data-fact="">2026-12-20: Yea on house roll call 7 (On Passage) — H.R. 23
            <span class="vote-plain" data-vote-plain="">Final vote on whether to pass H.R. 23 (Illegitimate Court Counteraction Act), which imposes sanctions against foreign persons (individuals and entities) who assist the International Criminal Court (ICC) in investigating, arresting, detaining, or prosecuting certain individuals. <a class="vote-plain-source cite" href="https://www.congress.gov/bill/119th-congress/house-bill/23" rel="noopener noreferrer">Congress.gov</a></span>
          </span>
        </li>
        <li>
          <span data-fact="">2025-11-12: Yea on house roll call 285 (On Motion to Concur in the Senate Amendment) — H.R. 5371
            <span class="vote-plain" data-vote-plain="">Vote on whether to concur in the amendment to H.R. 5371.</span>
            <span class="vote-earmark">
              <span class="vote-earmark-badge" data-earmark-badge="">Earmarks Disclosed</span>
              <span class="vote-earmark-note" data-earmark-note="">Earmarks are member-requested Community Project Funding or Congressionally Directed Spending projects directed to specific recipients or locations. Official Congressional disclosures list member-requested Community Project Funding (House) and Congressionally Directed Spending (Senate) projects, commonly called earmarks, in the Agriculture and Military Construction-VA divisions of this enacted law. <a class="vote-earmark-source cite" href="https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_ag_cds_public_law.pdf" rel="noopener noreferrer">Senate Appropriations (Ag CDS/CPF)</a></span>
            </span>
          </span>
        </li>
      </ul>`;
    host.appendChild(section);
  });
  await expect(page.locator("#voting-record")).toBeVisible();
}

async function expectVotePlainSummaries(page: Page) {
  const rows = page.locator("#voting-record .vote-list li");
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const summary = rows.nth(i).locator("[data-vote-plain]");
    await expect(summary).toBeVisible();
    const text = (await summary.innerText()).replace(/\s*Congress\.gov\s*$/i, "").trim();
    expect(isOneSentence(text)).toBe(true);
    expect(text.length).toBeGreaterThan(20);
  }
}

async function expectEarmarkDisclosure(page: Page) {
  const badge = page.locator("#voting-record [data-earmark-badge]").first();
  const note = page.locator("#voting-record [data-earmark-note]").first();
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText("Earmarks Disclosed");
  await expect(note).toBeVisible();
  const noteText = (await note.innerText()).toLowerCase();
  expect(noteText).toContain("community project funding");
  expect(noteText).toContain("congressionally directed spending");
  for (const word of ["pork", "boondoggle", "wasteful", "corrupt", "kickback"]) {
    expect(noteText.includes(word)).toBe(false);
  }
  const source = note.locator("a").first();
  if (await source.count()) {
    await expect(source).toHaveAttribute("rel", /noopener/);
    await expect(source).toHaveAttribute("href", /^https:\/\/(www\.)?(appropriations\.senate\.gov|appropriations\.house\.gov|congress\.gov|govinfo\.gov)\//);
  }
  const plain = page.locator("#voting-record [data-vote-plain]").last();
  const plainText = (await plain.innerText()).replace(/\s*Congress\.gov\s*$/i, "").trim();
  expect(isOneSentence(plainText)).toBe(true);
  expect(await plain.locator("[data-earmark-badge], [data-earmark-note]").count()).toBe(0);
}

test("voting-record rows show a one-sentence plain-English summary", async ({ page }) => {
  const path = await firstProfilePath(page);
  if (path) {
    const response = await page.goto(path + "#voting-record");
    expect(response?.status()).toBeLessThan(400);
    const record = page.locator("#voting-record");
    if (await record.count()) {
      await expect(record).toBeVisible();
      if (await page.locator("#voting-record .vote-list li").count()) {
        await expectVotePlainSummaries(page);
        return;
      }
    }
  }
  await injectVotingRecordFixture(page);
  await expectVotePlainSummaries(page);
});

test.describe("mobile voting-record summaries", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("plain-English vote summaries stay readable without overflow at 390x844", async ({ page }) => {
    const path = await firstProfilePath(page);
    if (path) {
      await page.goto(path + "#voting-record");
      if (await page.locator("#voting-record .vote-list li").count()) {
        await expectVotePlainSummaries(page);
        await expectNoHorizontalOverflow(page);
        return;
      }
    }
    await injectVotingRecordFixture(page);
    await expectVotePlainSummaries(page);
    await expectNoHorizontalOverflow(page);
  });
});

test("voting-record rows can show a neutral earmark disclosure badge", async ({ page }) => {
  const path = await firstProfilePath(page);
  if (path) {
    await page.goto(path + "#voting-record");
    if (await page.locator("#voting-record [data-earmark-badge]").count()) {
      await expectEarmarkDisclosure(page);
      return;
    }
  }
  await injectVotingRecordFixture(page);
  await expectEarmarkDisclosure(page);
});

test.describe("mobile earmark disclosure", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("earmark disclosure badge and note stay readable without overflow at 390x844", async ({ page }) => {
    await injectVotingRecordFixture(page);
    await expectEarmarkDisclosure(page);
    await expectNoHorizontalOverflow(page);
  });
});

const SAMPLE_ADDRESS = "123 Main St, Houston, TX 77008";

async function mockAddressLookup(page: Page, payload: Record<string, unknown>, status = 200) {
  await page.route("**/api/geo/address-lookup", async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().url()).not.toContain("Main");
    expect(route.request().url()).not.toContain("77008");
    const body = route.request().postData() || "";
    expect(body).toContain("address");
    await route.fulfill({
      status,
      contentType: "application/json",
      headers: { "Cache-Control": "private, no-store" },
      body: JSON.stringify(payload),
    });
  });
}

test("street address search renders narrowed cards and keeps the address out of the URL", async ({ page }) => {
  const leaked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("Main") || request.url().includes("Houston") || request.url().includes("77008")) leaked.push(request.url());
  });
  await mockHoustonZipLookup(page);
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        members: [
          { slug: "tx-senate-a", name: "Senate A", chamber: "senate", state: "TX", district: null, party: "Republican" },
          { slug: "tx-house-18", name: "House Eighteen", chamber: "house", state: "TX", district: 18, party: "Democratic" },
          { slug: "tx-house-7", name: "House Seven", chamber: "house", state: "TX", district: 7, party: "Republican" },
        ],
      }),
    });
  });
  await mockAddressLookup(page, {
    matched: true,
    stateFips: "48",
    stateCode: "TX",
    congressionalDistrict: "TX-18",
    stateSenateDistrict: "15",
    stateHouseDistrict: "145",
    countyFips: "48201",
    countyName: "Harris County",
    placeFips: "4835000",
    placeName: "Houston city",
    zip: "77008",
    source: "U.S. Census Bureau Geocoder",
    sourceUrl: "https://geocoding.geo.census.gov/",
  });
  await page.goto("/");
  await expect(page.locator("#name-filter")).toHaveAttribute("placeholder", /name, 5-digit ZIP, or street address/i);
  await page.locator("#name-filter").fill(SAMPLE_ADDRESS);
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  await expect(page.locator("#address-privacy-note")).toContainText("never stored or logged by Politidex");
  await expect(page.locator("#zip-lookup-results").getByText("TX-18", { exact: true })).toBeVisible();
  await expect(page.locator("#zip-lookup-results").getByText("TX-7", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "House Eighteen" })).toBeVisible();
  await expect(page.getByRole("link", { name: "House Seven" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "John Whitmire" })).toBeVisible();
  await expect(page.locator("#zip-lookup-clear")).toBeVisible();
  expect(page.url()).not.toContain("Main");
  expect(page.url()).not.toContain("77008");
  expect(new URL(page.url()).searchParams.get("q")).toBeNull();
  expect(new URL(page.url()).searchParams.get("address")).toBeNull();
  expect(leaked).toEqual([]);
  const stored = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
  expect(JSON.stringify(stored)).not.toContain("Main");
  await page.locator("#zip-lookup-clear").click();
  await expect(page.locator("#zip-lookup-results")).toHaveCount(0);
});

test("a 5-digit ZIP search never calls the address lookup endpoint", async ({ page }) => {
  let addressCalls = 0;
  await mockHoustonZipLookup(page);
  await page.route("**/api/geo/address-lookup", async (route) => {
    addressCalls += 1;
    await route.fulfill({ status: 500, body: "{}" });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("77008");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  expect(addressCalls).toBe(0);
  expect(page.url()).not.toContain("77008");
});

test("address lookup falls back to ZIP-wide districts when the geocoder is unavailable", async ({ page }) => {
  await mockHoustonZipLookup(page);
  await mockAddressLookup(page, { matched: false, error: "unavailable", zip: "77008" }, 503);
  await page.goto("/");
  await page.locator("#name-filter").fill(SAMPLE_ADDRESS);
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#address-zip-fallback")).toContainText("ZIP-wide districts");
  await expect(page.locator("#zip-lookup-results").getByText("TX-18", { exact: true })).toBeVisible();
  await expect(page.locator("#zip-lookup-results").getByText("TX-7", { exact: true })).toBeVisible();
  expect(page.url()).not.toContain("Main");
  expect(page.url()).not.toContain("77008");
});

test.describe("mobile street address lookup", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("narrowed address cards stay readable at 390x844 with a clean URL", async ({ page }) => {
    await mockHoustonZipLookup(page);
    await mockAddressLookup(page, {
      matched: true,
      stateFips: "48",
      stateCode: "TX",
      congressionalDistrict: "TX-18",
      stateSenateDistrict: "15",
      stateHouseDistrict: "145",
      countyFips: "48201",
      countyName: "Harris County",
      placeFips: "4835000",
      placeName: "Houston city",
      zip: "77008",
      source: "U.S. Census Bureau Geocoder",
      sourceUrl: "https://geocoding.geo.census.gov/",
    });
    await page.goto("/");
    const search = page.locator("#name-filter");
    const go = page.locator("#zip-lookup-go");
    await expect(search).toBeVisible();
    const searchBox = await search.boundingBox();
    const goBox = await go.boundingBox();
    expect(searchBox && goBox).toBeTruthy();
    expect(searchBox!.height).toBeGreaterThanOrEqual(44);
    expect(goBox!.height).toBeGreaterThanOrEqual(44);
    await search.fill(SAMPLE_ADDRESS);
    await go.click();
    await expect(page.locator("#zip-lookup-results")).toBeVisible();
    await expect(page.locator("#zip-federal")).toBeVisible();
    await expect(page.locator("#zip-state-legislature")).toBeVisible();
    await expect(page.locator("#zip-local-officials")).toBeVisible();
    expect(page.url()).not.toContain("Main");
    expect(page.url()).not.toContain("77008");
    await expectNoHorizontalOverflow(page);
  });
});

async function expectOfficialsReport(page: Page) {
  const dialog = page.getByRole("dialog", { name: "My Elected Officials Report" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "My Elected Officials Report" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Federal", exact: true })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "State", exact: true })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Local", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Print / Save as PDF" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(dialog.getByText(/non-government civic field guide/i)).toBeVisible();
  await expect(dialog.getByText(/corrections@politidex\.icu/).first()).toBeVisible();
  await expect(dialog.getByText("Main St")).toHaveCount(0);
}

test("ZIP lookup opens an ephemeral My Elected Officials Report without leaking the ZIP", async ({ page }) => {
  const leaked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("77008")) leaked.push(request.url());
  });
  await mockHoustonZipLookup(page);
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        members: [
          { slug: "tx-senate-a", name: "Senate A", chamber: "senate", state: "TX", district: null, party: "Republican", source_url: "https://bioguide.congress.gov/search/bio/A000001" },
          { slug: "tx-house-18", name: "House Eighteen", chamber: "house", state: "TX", district: 18, party: "Democratic", source_url: "https://bioguide.congress.gov/search/bio/B000002" },
          { slug: "tx-house-7", name: "House Seven", chamber: "house", state: "TX", district: 7, party: "Republican", source_url: "https://bioguide.congress.gov/search/bio/C000003" },
        ],
      }),
    });
  });
  await page.goto("/");
  await page.locator("#name-filter").fill("77008");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  const beforeUrl = page.url();
  const beforeStore = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie }));
  await page.getByRole("button", { name: "My Elected Officials Report" }).click();
  await expectOfficialsReport(page);
  await expect(page.getByRole("dialog", { name: "My Elected Officials Report" }).getByRole("link", { name: "House Eighteen" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "My Elected Officials Report" }).locator("a[href*='senate.texas.gov']").first()).toBeVisible();
  expect(page.url()).toBe(beforeUrl);
  expect(page.url()).not.toContain("77008");
  expect(new URL(page.url()).search).toBe("");
  expect(leaked).toEqual([]);
  const afterOpen = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie }));
  expect(afterOpen).toEqual(beforeStore);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "My Elected Officials Report" })).toHaveCount(0);
  expect(page.url()).toBe(beforeUrl);
  const afterClose = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie }));
  expect(afterClose).toEqual(beforeStore);
});

test("street address lookup opens My Elected Officials Report with public geography only", async ({ page }) => {
  const leaked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("Main") || request.url().includes("Houston") || request.url().includes("77008")) leaked.push(request.url());
  });
  await mockHoustonZipLookup(page);
  await page.route("**/api/geo/roster", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        members: [
          { slug: "tx-senate-a", name: "Senate A", chamber: "senate", state: "TX", district: null, party: "Republican" },
          { slug: "tx-house-18", name: "House Eighteen", chamber: "house", state: "TX", district: 18, party: "Democratic" },
          { slug: "tx-house-7", name: "House Seven", chamber: "house", state: "TX", district: 7, party: "Republican" },
        ],
      }),
    });
  });
  await mockAddressLookup(page, {
    matched: true,
    stateFips: "48",
    stateCode: "TX",
    congressionalDistrict: "TX-18",
    stateSenateDistrict: "15",
    stateHouseDistrict: "145",
    countyFips: "48201",
    countyName: "Harris County",
    placeFips: "4835000",
    placeName: "Houston city",
    zip: "77008",
    source: "U.S. Census Bureau Geocoder",
    sourceUrl: "https://geocoding.geo.census.gov/",
  });
  await page.goto("/");
  await page.locator("#name-filter").fill(SAMPLE_ADDRESS);
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  const beforeUrl = page.url();
  const beforeStore = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie }));
  leaked.length = 0;
  await page.getByRole("button", { name: "My Elected Officials Report" }).click();
  await expectOfficialsReport(page);
  const dialog = page.getByRole("dialog", { name: "My Elected Officials Report" });
  await expect(dialog.getByText("Houston, TX · TX-18 · TX Senate 15 · TX House 145")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "House Eighteen" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "House Seven" })).toHaveCount(0);
  await expect(dialog.getByText("123 Main St")).toHaveCount(0);
  expect(page.url()).toBe(beforeUrl);
  expect(page.url()).not.toContain("Main");
  expect(page.url()).not.toContain("77008");
  expect(leaked).toEqual([]);
  const afterOpen = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie }));
  expect(JSON.stringify(afterOpen)).not.toContain("Main");
  expect(afterOpen.session).toEqual(beforeStore.session);
  expect(afterOpen.cookie).toBe(beforeStore.cookie);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  expect(page.url()).toBe(beforeUrl);
});

test.describe("mobile officials report", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("My Elected Officials Report stays readable at 390x844", async ({ page }) => {
    await mockHoustonZipLookup(page);
    await page.goto("/");
    await page.locator("#name-filter").fill("77008");
    await page.locator("#zip-lookup-go").click();
    const open = page.getByRole("button", { name: "My Elected Officials Report" });
    await expect(open).toBeVisible();
    const box = await open.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await open.click();
    await expectOfficialsReport(page);
    await expectNoHorizontalOverflow(page);
    const printBox = await page.getByRole("button", { name: "Print / Save as PDF" }).boundingBox();
    expect(printBox).toBeTruthy();
    expect(printBox!.height).toBeGreaterThanOrEqual(44);
    const bottomHit = await page.evaluate(() => {
      const node = document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 8);
      return {
        inPortal: Boolean(node && node.closest(".officials-report-portal")),
        inNav: Boolean(node && node.closest("nav.primary-nav")),
      };
    });
    expect(bottomHit.inPortal).toBe(true);
    expect(bottomHit.inNav).toBe(false);
  });
});

test("print media hides site chrome and starts the officials report at the top of the page", async ({ page }) => {
  await mockHoustonZipLookup(page);
  await page.goto("/");
  await page.locator("#name-filter").fill("77008");
  await page.locator("#zip-lookup-go").click();
  await page.getByRole("button", { name: "My Elected Officials Report" }).click();
  await expectOfficialsReport(page);
  const screenHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.emulateMedia({ media: "print" });
  const printed = await page.evaluate(() => {
    const portal = document.querySelector(".officials-report-portal");
    const others = [...document.body.children].filter((node) => !node.classList.contains("officials-report-portal"));
    const report = document.querySelector(".officials-report");
    const docTop = (node: Element | null) => node ? node.getBoundingClientRect().top + window.scrollY : -1;
    return {
      otherDisplays: others.map((node) => getComputedStyle(node).display),
      portalTop: docTop(portal),
      reportTop: docTop(report),
      portalHeight: portal ? portal.getBoundingClientRect().height : 0,
      scrollHeight: document.documentElement.scrollHeight,
    };
  });
  expect(printed.otherDisplays.length).toBeGreaterThan(0);
  expect(printed.otherDisplays.every((value) => value === "none")).toBe(true);
  expect(printed.portalTop).toBeGreaterThanOrEqual(0);
  expect(printed.portalTop).toBeLessThan(24);
  expect(printed.reportTop).toBeGreaterThanOrEqual(0);
  expect(printed.reportTop).toBeLessThan(24);
  expect(printed.scrollHeight).toBeLessThanOrEqual(printed.portalHeight + 48);
  expect(printed.scrollHeight).toBeLessThan(screenHeight + printed.portalHeight);
  await page.emulateMedia({ media: "screen" });
});
