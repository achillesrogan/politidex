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

test.describe("mobile home filters", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("collapsed catalog filters have no serious axe violations", async ({ page }) => {
    await page.goto("/");
    await page.locator(".field-app").waitFor();
    await expect(page.locator(".filter-toggle")).toBeVisible();
    await expect(page.locator("#zip-filter")).toBeVisible();
    const collapsed = await new AxeBuilder({ page }).analyze();
    expect(collapsed.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => item.id + " " + item.help)).toEqual([]);
    await page.locator(".filter-toggle").click();
    await expect(page.locator("#state-filter")).toBeVisible();
    await expect(page.locator("#zip-filter")).toBeVisible();
    const open = await new AxeBuilder({ page }).analyze();
    expect(open.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => item.id + " " + item.help)).toEqual([]);
  });
});
