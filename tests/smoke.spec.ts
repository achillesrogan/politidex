import { expect, test } from "@playwright/test";

const routes = [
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
  "/login",
];

for (const path of routes) {
  test(path + " uses the handheld shell and noindex", async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBeLessThan(400);
    await expect(page.locator(".field-app")).toBeVisible();
    const robots = page.locator('meta[name="robots"]');
    await expect(robots).toHaveAttribute("content", /noindex/i);
    const header = await response?.headerValue("x-robots-tag");
    expect(header || "").toMatch(/noindex/i);
    await expect(page).toHaveScreenshot((path.replace(/\//g, "") || "home") + ".png", { animations: "disabled", caret: "hide" });
  });
}

test("a missing page uses the handheld shell and noindex", async ({ page }) => {
  const response = await page.goto("/not-a-real-page");
  expect(response?.status()).toBe(404);
  await expect(page.locator(".field-app")).toBeVisible();
  const robots = await page.locator('meta[name="robots"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute("content") || ""));
  expect(robots.some((content) => /noindex/i.test(content))).toBe(true);
  await expect(page).toHaveScreenshot("not-found.png", { animations: "disabled", caret: "hide" });
});
