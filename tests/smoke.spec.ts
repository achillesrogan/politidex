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
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link", { name: "Browse" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Search" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Compare" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Money" })).toBeVisible();
  await expect(nav.getByRole("button", { name: "More" })).toBeVisible();
  await expect(page.locator("a.brand")).toHaveAttribute("href", "/");
  const hrefs = await nav.locator("a").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href") || ""));
  expect(hrefs.some((href) => /analytics|forecasts|trending|politi-matrix/.test(href))).toBe(false);
}

for (const path of pages) {
  test(path + " uses the handheld shell and noindex", async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBeLessThan(400);
    await expectHandheld(page, response);
    if (path === "/compare") await expect(page.getByText("No officials are on file for comparison in this build.")).toBeVisible();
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

test("brand link returns to the home page", async ({ page }) => {
  await page.goto("/people");
  await page.locator("a.brand").click();
  await expect(page).toHaveURL("/");
  await page.goto("/about");
  await page.locator("a.brand").click();
  await expect(page).toHaveURL("/");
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
  await expect(page.getByRole("link", { name: "About" })).toBeVisible();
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
