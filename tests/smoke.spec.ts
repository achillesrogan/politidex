import { expect, test, type Page, type Response } from "@playwright/test";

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
