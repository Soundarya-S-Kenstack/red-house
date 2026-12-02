import { test, expect, propertyPayload } from "./support/fixtures.js";
import { db } from "./support/db.js";
import { ENQUIRY_PHONE, RUN_ID } from "./support/env.js";

/**
 * Buyer → partner lead flow:
 *   guest submits the enquiry form on a listing ─▶ row in `enquiries`
 *   ─▶ partner's Leads page (and moves it through the pipeline)
 *   ─▶ admin's Leads page.
 *
 * The enquiry form is only shown for listings with no usable phone (Call /
 * WhatsApp links replace it otherwise), so the test strips phone numbers from
 * the listing API responses the page receives.
 */
test.describe.configure({ mode: "serial" });

const TITLE = `E2E-PW ${RUN_ID} Enquiry Villa`;
const BUYER = `E2E Buyer ${RUN_ID}`;
let listing;

function stripPhones(value) {
  if (Array.isArray(value)) return value.map(stripPhones);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, /phone|mobile/i.test(k) ? null : stripPhones(v)])
    );
  }
  return value;
}

/**
 * The detail page reads the listing from the catalogue (GET /properties) or
 * by slug, and the partner from /agents — strip phones from all of them.
 */
async function withoutPhones(page) {
  await page.route(/\/api\/(properties|projects|agents)(\/[^?]*)?(\?.*)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    const json = await res.json();
    await route.fulfill({ response: res, json: stripPhones(json) });
  });
}

test("arrange: partner has a published listing", async ({ agentApi }) => {
  const res = await agentApi.post("/properties", propertyPayload(TITLE, { type: "Villa", price: 9_900_000 }));
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  listing = res.data;
});

test("enquiry form validates before sending", async ({ page }) => {
  await withoutPhones(page);
  let posted = 0;
  page.on("request", (r) => { if (r.method() === "POST" && r.url().endsWith("/api/enquiries")) posted++; });

  await page.goto(`/property/${listing.slug}`);
  await page.getByRole("button", { name: "Contact Owner" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Phone").fill("12345");
  await dialog.getByRole("button", { name: "Send enquiry" }).click();

  await expect(dialog.getByText("Required")).toBeVisible();
  await expect(dialog.getByText("Enter a 10-digit Indian mobile number")).toBeVisible();
  expect(posted).toBe(0);
});

test("guest submits an enquiry from the listing page", async ({ page }) => {
  await withoutPhones(page);

  await page.goto(`/property/${listing.slug}`);
  await page.getByRole("button", { name: "Contact Owner" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Your name").fill(BUYER);
  await dialog.getByLabel("Phone").fill(ENQUIRY_PHONE);
  await dialog.getByLabel("Message (optional)").fill(`Is ${TITLE} still available?`);

  const [req] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/enquiries") && r.request().method() === "POST"),
    dialog.getByRole("button", { name: "Send enquiry" }).click(),
  ]);
  expect(req.status()).toBe(200);
  expect(req.request().postDataJSON()).toMatchObject({
    listingType: "property",
    listingId: listing.id,
    name: BUYER,
    phone: ENQUIRY_PHONE,
  });
  await expect(dialog.getByText("Enquiry sent")).toBeVisible();

  // Persisted against the right listing.
  const row = db("enquiries", ENQUIRY_PHONE).rows.find((r) => r.name === BUYER);
  expect(row).toMatchObject({ listing_type: "property", listing_id: listing.id, status: "new" });
});

test("partner sees the lead and moves it through the pipeline", async ({ agentPage: page }) => {
  await page.goto("/agent/enquiries");
  const row = page.getByRole("row").filter({ hasText: BUYER });
  await expect(row).toBeVisible();
  await expect(row.getByText(ENQUIRY_PHONE)).toBeVisible();
  await expect(row.getByRole("link", { name: TITLE })).toBeVisible();

  await row.getByRole("button", { name: "Mark contacted" }).click();
  await expect(page.getByText("Lead marked contacted")).toBeVisible();
  await row.getByRole("button", { name: "Mark closed" }).click();
  await expect(page.getByText("Lead marked closed")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: BUYER }).getByText(/closed/i).first()).toBeVisible();
  expect(db("enquiries", ENQUIRY_PHONE).rows.find((r) => r.name === BUYER).status).toBe("closed");
});

test("admin sees the lead on the Leads page", async ({ adminPage: page }) => {
  await page.goto("/admin/enquiries");
  await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: BUYER });
  await expect(row).toBeVisible();
  await expect(row.getByRole("link", { name: TITLE })).toBeVisible();
});

test("a guest cannot change a lead's status", async ({ guestApi }) => {
  const row = db("enquiries", ENQUIRY_PHONE).rows.find((r) => r.name === BUYER);
  const res = await guestApi.put(`/enquiries/${row.id}/status`, { status: "new" });
  expect(res.status).toBe(401);
});

test("cleanup: partner removes the listing", async ({ agentApi }) => {
  const res = await agentApi.del(`/properties/${listing.id}`);
  expect(res.status).toBe(200);
});
