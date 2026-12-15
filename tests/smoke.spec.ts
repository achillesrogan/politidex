import { expect, test, type Page, type Response } from "@playwright/test";

const pages = [
  "/",
  "/about",
  "/people",
  "/methodology",
  "/privacy",
  "/terms",
  "/corrections",
  "/definitions",
  "/data-sources",
  "/connections",
  "/money-flow",
  "/analytics",
  "/forecasts",
  "/trending",
  "/politi-matrix",
  "/compare",
  "/search",
  "/more",
  "/login",
  "/reply/verify",
];

const signedOut = ["/account", "/account?delete=confirm", "/reply/review"];

const missing = ["/not-a-real-page", "/p/_none", "/org/_none"];

async function expectHandheld(page: Page, response: Response | null) {
  await expect(page.locator(".field-app")).toBeVisible();
  const robots = await page.locator('meta[name="robots"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute("content") || ""));
  expect(robots.some((content) => /noindex/i.test(content))).toBe(true);
  expect((await response?.headerValue("x-robots-tag")) || "").toMatch(/noindex/i);
  const tabs = page.locator("nav.primary-nav > a");
  await expect(tabs).toHaveText(["Browse", "Search", "Compare", "Money", "More"]);
  const hrefs = await tabs.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href") || ""));
  expect(hrefs.some((href) => /analytics|forecasts|trending|politi-matrix/.test(href))).toBe(false);
}

for (const path of pages) {
  test(path + " uses the handheld shell and noindex", async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBeLessThan(400);
    await expectHandheld(page, response);
    if (path === "/compare") await expect(page.getByText("Coming soon.")).toBeVisible();
    if (path === "/corrections") await expect(page.getByText("This form is not open yet.")).toBeVisible();
    if (path === "/login") await expect(page.getByText("Sign-in is not available yet")).toBeVisible();
    if (path === "/reply/verify") await expect(page.getByText("This link is not valid.")).toBeVisible();
  });
}

for (const path of signedOut) {
  test(path + " sends a signed-out visitor to sign-in", async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBeLessThan(400);
    expect(new URL(page.url()).pathname).toBe("/login");
    expect(response?.request().redirectedFrom()).toBeTruthy();
    await expectHandheld(page, response);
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
