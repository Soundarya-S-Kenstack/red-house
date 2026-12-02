import { test, expect, propertyPayload } from "./support/fixtures.js";
import { API_URL, AGENT, RUN_ID } from "./support/env.js";

/**
 * One listing followed through every place it shows up:
 *
 *   partner posts ─▶ public list + detail ─▶ partner "My Listings"
 *        ─▶ admin "Listings" ─▶ admin unpublishes (hidden publicly, partner sees status)
 *        ─▶ admin republishes ─▶ partner deletes in the UI ─▶ gone everywhere
 *
 * Steps depend on each other, so the group runs serially and stops at the
 * first failure.
 */
test.describe.configure({ mode: "serial" });

const TITLE = `E2E-PW ${RUN_ID} Lifecycle Apartment`;
let listing; // API response for the created property

/** The card on a list page whose heading is `title` (innermost wrapper). */
const cardFor = (page, title) =>
  page.locator("div")
    .filter({ has: page.getByRole("heading", { level: 3, name: title }) })
    .filter({ has: page.getByRole("button", { name: /compare/i }) })
    .filter({ has: page.getByRole("button", { name: /^(Save|Remove favorite)$/ }) })
    .last();

test("partner posts a property (API) and it is published immediately", async ({ agentApi }) => {
  const res = await agentApi.post("/properties", propertyPayload(TITLE, { price: 5_250_000 }));
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  listing = res.data;

  expect(listing).toMatchObject({
    title: TITLE,
    listingType: "buy",
    district: "Coimbatore",
    city: "Coimbatore",
    priceMin: 5_250_000,
    ownerPhone: AGENT.phone,
  });
  expect(listing.publicId).toMatch(/^A\d{4,}$/);
  expect(listing.slug).toBeTruthy();
});

test("listing appears on /buy and its card links to the detail page", async ({ page }) => {
  await page.goto("/buy");
  const card = cardFor(page, TITLE);
  await expect(card).toBeVisible();
  await expect(card.getByText(listing.publicId)).toBeVisible();
  await expect(card.getByText("₹ 52.50 L")).toBeVisible();

  await card.getByRole("heading", { level: 3, name: TITLE }).click();
  await expect(page).toHaveURL(new RegExp(`/property/${listing.slug}$`));
});

test("detail page shows the posted data and the partner's contact", async ({ page }) => {
  await page.goto(`/property/${listing.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
  await expect(page.getByText(`ID: ${listing.publicId}`)).toBeVisible();
  await expect(page.getByText("₹ 52.50 L").first()).toBeVisible();
  await expect(page.getByText("1,100 sqft").first()).toBeVisible();
  await expect(page.getByText(`${TITLE} — created by the Playwright e2e suite.`)).toBeVisible();

  const aside = page.getByRole("complementary").first();
  await expect(aside.getByRole("link", { name: "Call" })).toHaveAttribute("href", `tel:+91${AGENT.phone}`);
  await expect(aside.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", new RegExp(`wa\\.me/91${AGENT.phone}`));
  await expect(aside.getByText(AGENT.agency).first()).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(TITLE));
});

test("district filter keeps the listing and survives a reload", async ({ page }) => {
  await page.goto("/buy");
  await page.getByRole("checkbox", { name: /^Coimbatore/ }).check();
  await expect(page).toHaveURL(/district=Coimbatore/);
  await expect(cardFor(page, TITLE)).toBeVisible();

  await page.reload();
  await expect(page.getByRole("checkbox", { name: /^Coimbatore/ })).toBeChecked();
  await expect(cardFor(page, TITLE)).toBeVisible();
});

test("a different district filter excludes it", async ({ page }) => {
  await page.goto("/buy?district=Chennai");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { level: 3, name: TITLE })).toHaveCount(0);
});

test("partner sees it in My Listings as active", async ({ agentPage: page }) => {
  await page.goto("/agent/listings");
  const row = page.getByRole("row").filter({ hasText: TITLE });
  await expect(row).toBeVisible();
  await expect(row.getByRole("cell", { name: "Property · Sell" })).toBeVisible();
  await expect(row.getByRole("cell", { name: "active", exact: true })).toBeVisible();
  await expect(row.getByRole("link", { name: TITLE })).toHaveAttribute("href", `/property/${listing.slug}`);
});

test("admin sees it with the owner's details", async ({ adminPage: page }) => {
  await page.goto("/admin/listings");
  await page.getByPlaceholder("Search title, owner or mobile…").fill(TITLE);
  const row = page.getByRole("row").filter({ hasText: TITLE });
  await expect(row).toBeVisible();
  await expect(row.getByRole("cell", { name: listing.publicId })).toBeVisible();
  await expect(row.getByText(AGENT.phone)).toBeVisible();
  await expect(row.getByRole("cell", { name: "active", exact: true })).toBeVisible();
});

test("admin unpublishes it → hidden from /buy, partner sees the new status", async ({ adminPage: page, agentApi }) => {
  await page.goto("/admin/listings");
  await page.getByPlaceholder("Search title, owner or mobile…").fill(TITLE);
  const row = page.getByRole("row").filter({ hasText: TITLE });
  await row.getByRole("button", { name: "Unpublish" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Unpublish listing" }).click();
  await expect(page.getByText("Listing unpublished")).toBeVisible();
  await expect(row.getByRole("cell", { name: /unpublished|rejected/i })).toBeVisible();

  // Public list no longer shows it.
  await page.goto("/buy");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { level: 3, name: TITLE })).toHaveCount(0);

  // The owner still sees it, with its status.
  const mine = await agentApi.get("/my-listings");
  const own = mine.data.find((l) => l.id === listing.id);
  expect(own?.status).toBe("rejected");
});

test("unpublished listing's direct URL is hidden from the public, open to owner and admin", async ({ page, guestApi, agentApi, adminApi }) => {
  // Regression: GET /properties/{slug} used to ignore status, so an
  // unpublished listing stayed public to anyone with the link.
  const guest = await guestApi.get(`/properties/${listing.slug}`);
  expect(guest.status).toBe(404);
  expect(guest.body.message).toBe("Property not found"); // same as a missing listing

  // A junk token is treated as a guest, not an error.
  const junk = await page.request.get(`${API_URL}/properties/${listing.slug}`,
    { headers: { Authorization: "Bearer not-a-token" } });
  expect(junk.status()).toBe(404);

  const owner = await agentApi.get(`/properties/${listing.slug}`);
  expect(owner.status).toBe(200);
  expect(owner.data).toMatchObject({ id: listing.id, status: "rejected" });

  const admin = await adminApi.get(`/properties/${listing.slug}`);
  expect(admin.status).toBe(200);

  await page.goto(`/property/${listing.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: TITLE })).toHaveCount(0);
});

test("after republishing, the direct URL is public again", async ({ adminApi, guestApi }) => {
  // Republish via API here; the UI path is covered by the next test.
  const res = await adminApi.post(`/admin/listings/property/${listing.id}/approve`, {});
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  expect((await guestApi.get(`/properties/${listing.slug}`)).status).toBe(200);
  // Put it back to unpublished so the UI republish test has work to do.
  expect((await adminApi.post(`/admin/listings/property/${listing.id}/reject`, {})).status).toBe(200);
});

test("admin republishes it → back on /buy", async ({ adminPage: page }) => {
  await page.goto("/admin/listings");
  await page.getByPlaceholder("Search title, owner or mobile…").fill(TITLE);
  const row = page.getByRole("row").filter({ hasText: TITLE });
  await row.getByRole("button", { name: "Republish" }).click();
  await expect(page.getByText("Listing republished")).toBeVisible();

  await page.goto("/buy");
  await expect(cardFor(page, TITLE)).toBeVisible();
});

test("partner deletes it from My Listings → gone from panel, list and detail", async ({ agentPage: page, guestApi }) => {
  await page.goto("/agent/listings");
  const row = page.getByRole("row").filter({ hasText: TITLE });
  page.once("dialog", (d) => {
    expect(d.message()).toContain(TITLE);
    d.accept();
  });
  await row.getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { name: "My Listings" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: TITLE })).toHaveCount(0);

  const detail = await guestApi.get(`/properties/${listing.slug}`);
  expect(detail.status).toBe(404);

  await page.goto("/buy");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { level: 3, name: TITLE })).toHaveCount(0);
});
