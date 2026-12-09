import { expect, test, type Page, type Response } from "@playwright/test";

const shot = { animations: "disabled" as const, caret: "hide" as const };

const pages = [
  { path: "/", shot: "home" },
  { path: "/about", shot: "about" },
  { path: "/people", shot: "people" },
  { path: "/methodology", shot: "methodology" },
  { path: "/privacy", shot: "privacy" },
  { path: "/terms", shot: "terms" },
  { path: "/corrections", shot: "corrections" },
  { path: "/definitions", shot: "definitions" },
  { path: "/data-sources", shot: "data-sources" },
  { path: "/connections", shot: "connections" },
  { path: "/money-flow", shot: "money-flow" },
  { path: "/analytics", shot: "analytics" },
  { path: "/forecasts", shot: "forecasts" },
  { path: "/trending", shot: "trending" },
  { path: "/politi-matrix", shot: "politi-matrix" },
  { path: "/compare", shot: "compare" },
  { path: "/login", shot: "login" },
  { path: "/reply/verify", shot: "reply-verify" },
];

const signedOut = [
  { path: "/account", shot: "account" },
  { path: "/account?delete=confirm", shot: "account-delete" },
  { path: "/reply/review", shot: "reply-review" },
];

const missing = [
  { path: "/not-a-real-page", shot: "not-found" },
  { path: "/p/_none", shot: "profile-missing" },
  { path: "/org/_none", shot: "org-missing" },
];

async function expectHandheld(page: Page, response: Response | null) {
  await expect(page.locator(".field-app")).toBeVisible();
  const robots = await page.locator('meta[name="robots"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute("content") || ""));
  expect(robots.some((content) => /noindex/i.test(content))).toBe(true);
  expect((await response?.headerValue("x-robots-tag")) || "").toMatch(/noindex/i);
}

for (const route of pages) {
  test(route.path + " uses the handheld shell and noindex", async ({ page }) => {
    const response = await page.goto(route.path);
    expect(response?.status()).toBeLessThan(400);
    await expectHandheld(page, response);
    if (route.path === "/compare") await expect(page.getByText("The people index is off")).toBeVisible();
    if (route.path === "/corrections") await expect(page.getByText("This form is not open yet.")).toBeVisible();
    if (route.path === "/login") await expect(page.getByText("Sign-in is not available yet")).toBeVisible();
    if (route.path === "/reply/verify") await expect(page.getByText("This link is not valid.")).toBeVisible();
    await expect(page).toHaveScreenshot(route.shot + ".png", shot);
  });
}

for (const route of signedOut) {
  test(route.path + " sends a signed-out visitor to sign-in", async ({ page }) => {
    const response = await page.goto(route.path);
    expect(response?.status()).toBeLessThan(400);
    expect(new URL(page.url()).pathname).toBe("/login");
    expect(response?.request().redirectedFrom()).toBeTruthy();
    await expectHandheld(page, response);
    await expect(page.getByText("Sign-in is not available yet")).toBeVisible();
    await expect(page).toHaveScreenshot(route.shot + ".png", shot);
  });
}

for (const route of missing) {
  test(route.path + " uses the handheld shell and noindex", async ({ page }) => {
    const response = await page.goto(route.path);
    expect(response?.status()).toBe(404);
    await expectHandheld(page, response);
    await expect(page).toHaveScreenshot(route.shot + ".png", shot);
  });
}
