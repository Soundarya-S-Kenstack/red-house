import { test, expect } from "./support/fixtures.js";

/**
 * Every public route renders its main heading without a crash, a failed API
 * call (5xx) or an uncaught page error. Runs on desktop and mobile.
 */
const PUBLIC_PAGES = [
  { path: "/", heading: /Red House Properties/i },
  { path: "/buy", heading: /Buy Properties/i },
  { path: "/rent", heading: /rent/i },
  { path: "/plots", heading: /plot|land/i },
  { path: "/commercial", heading: /commercial/i },
  { path: "/projects", heading: /project/i },
  { path: "/pg", heading: /PG|hostel/i },
  { path: "/joint-ventures", heading: /joint venture/i },
  { path: "/products", heading: /product/i },
  { path: "/services", heading: /service/i },
  { path: "/agents", heading: /partner/i },
  { path: "/become-agent", heading: /partner/i },
  { path: "/about", heading: /.+/ },
  { path: "/contact", heading: /.+/ },
  { path: "/terms", heading: /terms/i },
  { path: "/privacy", heading: /privacy/i },
  { path: "/compare", heading: /compare/i },
  { path: "/favorites", heading: /saved|favou?rite/i },
];

for (const { path, heading } of PUBLIC_PAGES) {
  test(`renders ${path}`, async ({ page }) => {
    const pageErrors = [];
    const serverErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("response", (r) => {
      if (r.url().includes("/api/") && r.status() >= 500) serverErrors.push(`${r.status()} ${r.url()}`);
    });

    await page.goto(path);
    // Some pages lead with an empty state (h3) instead of an h1.
    await expect(page.getByRole("main").getByRole("heading", { name: heading }).first()).toBeVisible();
    await page.waitForLoadState("networkidle");

    expect(serverErrors, "API calls that returned 5xx").toEqual([]);
    expect(pageErrors, "uncaught page errors").toEqual([]);
  });
}

test("unknown route shows the 404 page", async ({ page }) => {
  await page.goto("/definitely-not-a-page");
  await expect(page).toHaveTitle(/not found/i);
});

test("unknown property slug shows a not-found state, not a crash", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.goto("/property/e2e-no-such-listing-000");
  await expect(page.getByText(/not found|no longer available|doesn.t exist/i).first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});
