import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const routes = ["/", "/people", "/privacy", "/money-flow", "/login", "/methodology", "/terms", "/about", "/data-sources", "/definitions"];

for (const path of routes) {
  test(path + " has no serious axe violations", async ({ page }) => {
    await page.goto(path);
    await page.locator(".field-app").waitFor();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
    expect(serious.map((item) => item.id + " " + item.help)).toEqual([]);
  });
}

test("data-sources keeps source links out of the summary", async ({ page }) => {
  await page.goto("/data-sources");
  await page.locator(".field-app").waitFor();
  await expect(page.locator("summary a")).toHaveCount(0);
  await expect(page.locator(".source-fold .reading-fold-body a")).toHaveCount(11);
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
