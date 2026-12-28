import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const routes = ["/", "/privacy", "/methodology", "/terms", "/about", "/data-sources", "/definitions", "/corrections", "/more"];

for (const path of routes) {
  test(path + " has no serious axe violations", async ({ page }) => {
    await page.goto(path);
    await page.locator(".field-app").waitFor();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
    expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
  });
}

const SOURCE_NAMES = [
  "Congress.gov API v3 (Library of Congress)",
  "Office of the Clerk, U.S. House — roll-call votes",
  "Office of the Clerk, U.S. House — member data",
  "U.S. Senate — roll-call votes",
  "U.S. Senate — committee memberships",
  "Federal Election Commission — OpenFEC API",
  "Federal Election Commission — 2026 bulk files",
  "Senate Office of Public Records — LDA.gov",
  "The White House — The Cabinet",
  "U.S. Senate — senators’ contact information (XML)",
  "unitedstates/congress-legislators",
  "U.S. Census Bureau — Congressional District relationship files",
  "Federal Election Commission — candidate master",
  "Vote.gov and state election offices",
];

test("each data source name appears once and its link is the click target", async ({ page }) => {
  await page.goto("/data-sources");
  await page.locator(".field-app").waitFor();
  const text = await page.locator("#main > .max-w-4xl").innerText();
  for (const name of SOURCE_NAMES) {
    expect(text.split(name).length - 1, name).toBe(1);
  }
  const links = page.locator("#main > .max-w-4xl a");
  const count = await links.count();
  const blocked: string[] = [];
  for (let i = 0; i < count; i++) {
    const link = links.nth(i);
    await link.scrollIntoViewIfNeeded();
    const misses = await link.evaluate((node) => {
      const found: string[] = [];
      for (const rect of node.getClientRects()) {
        if (rect.width < 8 || rect.height < 8) continue;
        const inset = Math.min(4, rect.width / 2 - 1);
        const points = [
          [rect.left + inset, rect.top + rect.height / 2],
          [rect.left + rect.width / 2, rect.top + rect.height / 2],
          [rect.right - inset, rect.top + rect.height / 2],
        ];
        for (const [x, y] of points) {
          const hit = document.elementFromPoint(x, y);
          if (!hit || !node.contains(hit)) found.push(node.textContent || "link");
        }
      }
      return found;
    });
    blocked.push(...misses);
  }
  expect(blocked).toEqual([]);
  const covered = await page.evaluate(() => {
    const links = [...document.querySelectorAll("#main > .max-w-4xl a")];
    const summaries = [...document.querySelectorAll("#main summary")];
    const hits: string[] = [];
    for (const link of links) {
      for (const rect of link.getClientRects()) {
        for (const summary of summaries) {
          const box = summary.getBoundingClientRect();
          const overlaps = rect.left < box.right && rect.right > box.left && rect.top < box.bottom && rect.bottom > box.top;
          if (overlaps) hits.push(link.textContent || "link");
        }
      }
    }
    return hits;
  });
  expect(covered).toEqual([]);
});

test("definitions keeps every term inside a dl", async ({ page }) => {
  await page.goto("/definitions");
  await page.locator(".field-app").waitFor();
  const parents = await page.locator("dt, dd").evaluateAll((nodes) => nodes.map((node) => node.parentElement?.tagName));
  expect(parents.length).toBeGreaterThan(0);
  expect(parents.every((tag) => tag === "DL")).toBe(true);
});

test("keyboard focus reaches the main screen from the skip link", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.locator(".skip");
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("open Sign in popover has no serious axe violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("dialog", { name: "Sign in" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
});

test("open More menu has no serious axe violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menu", { name: "More" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
});

test("profile category tabs have no serious axe violations", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator('a.card[href^="/p/"]');
  test.skip(!(await cards.count()), "profile pages are absent when the catalog snapshot is off");
  await cards.first().click();
  await page.locator(".field-app").waitFor();
  await expect(page.locator(".profile-tablist")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
});

async function mockA11yZipLookup(page: import("@playwright/test").Page) {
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
            sldl_split: true,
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
          "48201": { kind: "county", fips: "48201", slug: "harris", name: "Harris County", lookup_url: "https://www.harriscountytx.gov/Harris-County-Commissioner-Court-Precincts", lookup_label: "Harris County Commissioner Court Precincts", offices: [{ office: "Harris County Clerk Elections", url: "https://www.harrisvotes.com/" }] },
          "4835000": { kind: "place", fips: "4835000", slug: "houston", name: "City of Houston", lookup_url: "https://www.houstontx.gov/council/whoismycm.html", lookup_label: "Who Is My Council Member?", offices: [{ office: "City of Houston City Secretary / Elections", url: "https://www.houstontx.gov/citysec/" }] },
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
          { slug: "tx-house-18", name: "House Eighteen", chamber: "house", state: "TX", district: 18, party: "Democratic", portrait: { src: "https://www.congress.gov/img/member/example_200.jpg" } },
          { slug: "tx-house-7", name: "House Seven", chamber: "house", state: "TX", district: 7, party: "Republican" },
          { slug: "tx-senate-example", name: "Senate Example", chamber: "senate", state: "TX", district: null, party: "Republican", portrait: { src: "https://upload.wikimedia.org/wikipedia/commons/x.jpg" } },
        ],
      }),
    });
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
        officials: [
          { slug: "tx-harris-county-judge", name: "Lina Hidalgo", office: "Harris County Judge", jurisdiction: "harris", county_fips: "48201" },
          { slug: "tx-houston-mayor", name: "John Whitmire", office: "Mayor of Houston", jurisdiction: "houston", place_fips: "4835000" },
        ],
      }),
    });
  });
}

test("ZIP lookup grouped cards have no serious axe violations", async ({ page }) => {
  await page.route("https://www.congress.gov/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64") });
  });
  await mockA11yZipLookup(page);
  await page.goto("/");
  await page.locator(".field-app").waitFor();
  await page.locator("#name-filter").fill("77008");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  await expect(page.locator("#zip-federal .zip-card").first()).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
});

test.describe("mobile ZIP lookup cards", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("grouped ZIP cards have no serious axe violations at 390x844", async ({ page }) => {
    await page.route("https://www.congress.gov/**", async (route) => {
      await route.fulfill({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64") });
    });
    await mockA11yZipLookup(page);
    await page.goto("/");
    await page.locator(".field-app").waitFor();
    await page.locator("#name-filter").fill("77008");
    await page.locator("#zip-lookup-go").click();
    await expect(page.locator("#zip-lookup-results")).toBeVisible();
    await expect(page.locator("#zip-local-officials .zip-card").first()).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
    expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
  });
});

async function injectA11yVotingRecord(page: { goto: (url: string) => Promise<unknown>; locator: (sel: string) => { waitFor: () => Promise<unknown> }; evaluate: (fn: () => void) => Promise<unknown> }) {
  await page.goto("/");
  await page.locator(".field-app").waitFor();
  await page.evaluate(() => {
    const host = document.querySelector("#main") || document.body;
    const section = document.createElement("section");
    section.className = "lcd profile-section";
    section.id = "voting-record";
    section.setAttribute("aria-labelledby", "voting-record-heading");
    section.innerHTML = `
      <h2 id="voting-record-heading">Voting record</h2>
      <ul class="vote-list">
        <li>
          <span>2026-12-20: Yea on house roll call 7 (On Passage) — H.R. 23
            <span class="vote-plain" data-vote-plain="">Final vote on whether to pass H.R. 23 (Illegitimate Court Counteraction Act), which imposes sanctions against foreign persons (individuals and entities) who assist the International Criminal Court (ICC) in investigating, arresting, detaining, or prosecuting certain individuals. <a class="vote-plain-source cite" href="https://www.congress.gov/bill/119th-congress/house-bill/23" rel="noopener noreferrer">Congress.gov</a></span>
            <span class="vote-earmark">
              <span class="vote-earmark-badge" data-earmark-badge="">Earmarks Disclosed</span>
              <span class="vote-earmark-note" data-earmark-note="">Earmarks are member-requested Community Project Funding or Congressionally Directed Spending projects directed to specific recipients or locations. Official Congressional disclosures list these projects for this measure. <a class="vote-earmark-source cite" href="https://www.appropriations.senate.gov/wp-content/uploads/media/doc/fy26_ag_cds_public_law.pdf" rel="noopener noreferrer">Senate Appropriations (Ag CDS/CPF)</a></span>
            </span>
          </span>
        </li>
      </ul>`;
    host.appendChild(section);
  });
}

test("voting-record plain-English summaries have no serious axe violations", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator('a.card[href^="/p/"]');
  if (await cards.count()) {
    await cards.first().click();
    await page.locator(".field-app").waitFor();
    if (await page.locator("#voting-record [data-vote-plain]").count()) {
      await expect(page.locator("#voting-record [data-vote-plain]").first()).toBeVisible();
      const live = await new AxeBuilder({ page }).analyze();
      expect(live.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => item.id + " " + item.help)).toEqual([]);
      return;
    }
  }
  await injectA11yVotingRecord(page);
  await expect(page.locator("#voting-record [data-vote-plain]")).toBeVisible();
  await expect(page.locator("#voting-record [data-earmark-badge]")).toBeVisible();
  await expect(page.locator("#voting-record [data-earmark-note]")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
});

test.describe("mobile voting-record summaries", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("plain-English vote summaries have no serious axe violations at 390x844", async ({ page }) => {
    await injectA11yVotingRecord(page);
    await expect(page.locator("#voting-record [data-vote-plain]")).toBeVisible();
    await expect(page.locator("#voting-record [data-earmark-badge]")).toBeVisible();
    await expect(page.locator("#voting-record [data-earmark-note]")).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
    expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
  });
});

test("street address lookup cards have no serious axe violations", async ({ page }) => {
  await mockA11yZipLookup(page);
  await page.route("**/api/geo/address-lookup", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Cache-Control": "private, no-store" },
      body: JSON.stringify({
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
      }),
    });
  });
  await page.goto("/");
  await page.locator(".field-app").waitFor();
  await page.locator("#name-filter").fill("123 Main St, Houston, TX 77008");
  await page.locator("#zip-lookup-go").click();
  await expect(page.locator("#zip-lookup-results")).toBeVisible();
  await expect(page.locator("#address-privacy-note")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
});

test.describe("mobile street address lookup cards", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("narrowed address cards have no serious axe violations at 390x844", async ({ page }) => {
    await mockA11yZipLookup(page);
    await page.route("**/api/geo/address-lookup", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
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
        }),
      });
    });
    await page.goto("/");
    await page.locator(".field-app").waitFor();
    await page.locator("#name-filter").fill("123 Main St, Houston, TX 77008");
    await page.locator("#zip-lookup-go").click();
    await expect(page.locator("#zip-local-officials .zip-card").first()).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
    expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
  });
});

test("My Elected Officials Report dialog has no serious axe violations", async ({ page }) => {
  await mockA11yZipLookup(page);
  await page.goto("/");
  await page.locator(".field-app").waitFor();
  await page.locator("#name-filter").fill("77008");
  await page.locator("#zip-lookup-go").click();
  await page.getByRole("button", { name: "My Elected Officials Report" }).click();
  const dialog = page.getByRole("dialog", { name: "My Elected Officials Report" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
  expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
});

test.describe("mobile officials report dialog", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("report dialog has no serious axe violations at 390x844", async ({ page }) => {
    await mockA11yZipLookup(page);
    await page.goto("/");
    await page.locator(".field-app").waitFor();
    await page.locator("#name-filter").fill("77008");
    await page.locator("#zip-lookup-go").click();
    await page.getByRole("button", { name: "My Elected Officials Report" }).click();
    await expect(page.getByRole("dialog", { name: "My Elected Officials Report" })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
    expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
  });
});

test.describe("mobile home filters", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("collapsed catalog filters have no serious axe violations", async ({ page }) => {
    await page.goto("/");
    await page.locator(".field-app").waitFor();
    await expect(page.locator(".filter-toggle")).toBeVisible();
    await expect(page.locator("#name-filter")).toBeVisible();
    const collapsed = await new AxeBuilder({ page }).analyze();
    expect(collapsed.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => item.id + " " + item.help)).toEqual([]);
    await page.locator(".filter-toggle").click();
    await expect(page.locator("#state-filter")).toBeVisible();
    await expect(page.locator("#name-filter")).toBeVisible();
    const open = await new AxeBuilder({ page }).analyze();
    expect(open.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => item.id + " " + item.help)).toEqual([]);
  });
});
