import { test, expect } from "./support/fixtures.js";
import { RUN_ID } from "./support/env.js";

/**
 * Channel Partner "Posting" → listing-type chooser → publish one listing of
 * every kind through the real UI:
 *
 *   Sell · Rent / Lease · Wanted   — wizards inside the popup
 *   Project · JV · PG / Hostel · Product · Service — own posting pages
 *
 * Each test then confirms the listing exists via the partner's own
 * /my-listings. Everything the e2e partner posts is soft-deleted by
 * globalTeardown, and SMS/WhatsApp endpoints are stubbed by the fixtures.
 */
test.describe.configure({ mode: "serial" });

const TAG = `E2E-PW ${RUN_ID}`;
const CARDS = ["Sell", "Rent / Lease", "Wanted", "Project", "JV", "PG / Hostel", "Product", "Service"];

/** Opens the chooser from the partner home's Posting tile. */
async function openPosting(page) {
  await page.goto("/agent/offerings");
  await page.getByRole("main").getByText("Posting", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("New Property — choose listing type")).toBeVisible();
  return dialog;
}

/** Picks `option` in the custom dropdown labelled `label` inside `scope`. */
async function pick(page, scope, label, option) {
  await scope.getByLabel(label).filter({ visible: true }).first().click();
  await page.getByRole("option", { name: option }).filter({ visible: true }).first().click();
}

/** Picks the first real (non-placeholder) option of the dropdown `label`. */
async function pickFirst(page, scope, label) {
  await scope.getByLabel(label).filter({ visible: true }).first().click();
  await page.getByRole("option").filter({ visible: true }).nth(1).click();
}

/** District + City, waiting for the city list to load after the district. */
async function pickLocation(page, scope) {
  await pick(page, scope, /^District$/, /^Coimbatore/);
  await expect(scope.getByLabel(/^City/).filter({ visible: true }).first()).toBeEnabled();
  await pick(page, scope, /^City/, /^Coimbatore/);
}

const next = (scope) => scope.getByRole("button", { name: /^Continue/ }).filter({ visible: true }).click();

/** Last wizard step: there are no contact fields — the partner's registered number is used. */
async function consentAndPublish(scope, publishName) {
  await expect(scope.getByText("Ready to Publish?")).toBeVisible();
  await expect(scope.getByLabel(/^Phone \(Contact number\)|^Seller mobile|^Contact Number|^WhatsApp number/)).toHaveCount(0);
  await scope.getByRole("button", { name: publishName }).click();
}

/** Rows of the partner's own listings. */
async function myListings(agentApi) {
  const res = await agentApi.get("/my-listings");
  expect(res.status).toBe(200);
  return Array.isArray(res.data) ? res.data : res.data?.data || [];
}

const findTagged = (rows, title) => rows.find((r) => JSON.stringify(r).includes(title));

test("Posting opens the chooser with all eight listing types (tile and sidebar)", async ({ agentPage: page }) => {
  const dialog = await openPosting(page);
  for (const c of CARDS) await expect(dialog.getByText(c, { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/agent\/offerings$/);

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("complementary").getByRole("button", { name: /Posting/ }).click();
  await expect(page.getByRole("dialog").getByText("New Property — choose listing type")).toBeVisible();
});

test("Sell — publishes from the popup", async ({ agentPage: page, agentApi }) => {
  const title = `${TAG} Sell Apartment`;
  const d = await openPosting(page);
  await d.getByText("Sell", { exact: true }).click();
  await pick(page, d, /^Property Type/, /^Apartment/);
  await d.getByLabel("Listing Title (optional)").fill(title);
  await pickLocation(page, d);
  await next(d);
  await d.getByLabel(/^Total Area/).fill("1200");
  await d.getByLabel(/^Expected Price/).fill("5500000");
  await next(d);
  await next(d);
  await consentAndPublish(d, /^Publish Property/);

  await expect(page.getByText("Property published!")).toBeVisible();
  await expect(page).toHaveURL(/\/agent\/listings$/);
  const row = findTagged(await myListings(agentApi), title);
  expect(row, "sell listing in /my-listings").toBeTruthy();
  // Contact comes from the account, not a form.
  const me = await agentApi.get("/agents/me");
  const listing = await agentApi.get(`/properties/${row.slug || row.id}`);
  expect(listing.data?.contactPhone, "contact = partner's registered number").toBe(me.data.phone);
});

test("Rent / Lease — publishes from the popup", async ({ agentPage: page, agentApi }) => {
  const title = `${TAG} Rent Apartment`;
  const d = await openPosting(page);
  await d.getByText("Rent / Lease", { exact: true }).click();
  await pick(page, d, /^Property Type/, /^Apartment/);
  await d.getByLabel("Listing Title (optional)").fill(title);
  await pickLocation(page, d);
  await next(d);
  await d.getByLabel(/^Total Area/).fill("950");
  await d.getByLabel(/^Monthly Rent/).fill("18000");
  await next(d);
  await next(d);
  await consentAndPublish(d, /^Publish Property/);

  await expect(page.getByText("Property published!")).toBeVisible();
  expect(findTagged(await myListings(agentApi), title), "rent listing in /my-listings").toBeTruthy();
});

test("Wanted — publishes a requirement from the popup", async ({ agentPage: page, agentApi }) => {
  const title = `${TAG} Wanted Apartment`;
  const d = await openPosting(page);
  await d.getByText("Wanted", { exact: true }).click();
  await pick(page, d, /^Property Type/, /^Apartment/);
  await d.getByLabel("Listing Title (optional)").fill(title);
  await pickLocation(page, d);
  await next(d);
  await d.getByLabel(/^Total Area/).fill("1000");
  await d.locator("textarea").first().fill(`${title} — looking for a 2BHK near the city centre.`);
  await d.getByRole("button", { name: /^Publish Requirement/ }).click();

  await expect(page.getByText("Property published!")).toBeVisible();
  expect(findTagged(await myListings(agentApi), title), "wanted listing in /my-listings").toBeTruthy();
});

test("Project — card opens /post-project and a layout project publishes", async ({ agentPage: page, agentApi }) => {
  const title = `${TAG} Layout Project`;
  const d = await openPosting(page);
  await d.getByText("Project", { exact: true }).click();
  await expect(page).toHaveURL(/\/post-project$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const main = page.getByRole("main");
  await main.getByRole("radio", { name: /Layout/ }).click();
  await main.getByLabel(/^Project Title/).fill(title);
  await pickLocation(page, main);
  await next(main);
  await next(main);
  await next(main);
  await consentAndPublish(main, /^Publish Project/);

  await expect(page.getByText(/published/i).first()).toBeVisible();
  expect(findTagged(await myListings(agentApi), title), "project in /my-listings").toBeTruthy();
});

test("JV — card opens /post-jv and a joint venture publishes", async ({ agentPage: page, agentApi }) => {
  const isJv = (r) => JSON.stringify(r).toLowerCase().includes('"jv"');
  const before = (await myListings(agentApi)).filter(isJv).length;

  const d = await openPosting(page);
  await d.getByText("JV", { exact: true }).click();
  await expect(page).toHaveURL(/\/post-jv$/);

  const main = page.getByRole("main");
  await pickLocation(page, main);
  await main.getByRole("button", { name: /^Agriculture/ }).click();
  await main.getByRole("button", { name: /^Villa/ }).click();
  await main.getByLabel("Land area").fill("2");
  await next(main);
  await main.getByRole("button", { name: /^Negotiable/ }).click();
  await next(main);
  await next(main);
  await consentAndPublish(main, /^Publish JV/);

  await expect(page.getByText(/published/i).first()).toBeVisible();
  await expect.poll(async () => (await myListings(agentApi)).filter(isJv).length).toBe(before + 1);
});

test("PG / Hostel — card opens /post-pg and a PG publishes", async ({ agentPage: page, agentApi }) => {
  const title = `${TAG} PG Hostel`;
  const d = await openPosting(page);
  await d.getByText("PG / Hostel", { exact: true }).click();
  await expect(page).toHaveURL(/\/post-pg$/);

  const main = page.getByRole("main");
  await main.getByLabel(/^PG \/ Hostel Name/).fill(title);
  await pickLocation(page, main);
  await main.getByRole("button", { name: /^Girls/ }).click();
  await main.getByRole("button", { name: /^No$/ }).click();
  await next(main);
  await main.getByLabel(/^Rent \/ month/).first().fill("7500");
  await next(main);
  await next(main);
  await consentAndPublish(main, /^Publish PG/);

  await expect(page.getByText(/published/i).first()).toBeVisible();
  expect(findTagged(await myListings(agentApi), title), "PG in /my-listings").toBeTruthy();
});

test("Product — card opens /post-product and a product is listed", async ({ agentPage: page, agentApi }) => {
  const title = `${TAG} Product Sofa`;
  const d = await openPosting(page);
  await d.getByText("Product", { exact: true }).click();
  await expect(page).toHaveURL(/\/post-product$/);

  await pickFirst(page, page, /^Category$/);
  await page.getByLabel(/^Product Name/).fill(title);
  await page.getByLabel(/^Price \(₹\)/).fill("15000");
  await page.getByRole("button", { name: "Submit Product" }).click();

  await expect(page.getByRole("heading", { name: "Product listed!" })).toBeVisible();
  expect(findTagged(await myListings(agentApi), title), "product in /my-listings").toBeTruthy();
});

test("Service — card opens /post-service and a service is listed", async ({ agentPage: page, agentApi }) => {
  const title = `${TAG} Service Cleaning`;
  const d = await openPosting(page);
  await d.getByText("Service", { exact: true }).click();
  await expect(page).toHaveURL(/\/post-service$/);

  await pickFirst(page, page, /^Category$/);
  await page.getByLabel(/^Business \/ Service Name/).fill(title);
  await pickLocation(page, page);
  await page.getByPlaceholder("Describe your service in detail...").fill(`${title} — deep cleaning for homes and offices.`);
  await page.getByRole("button", { name: "Submit Service" }).click();

  await expect(page.getByRole("heading", { name: "Service listed!" })).toBeVisible();
  expect(findTagged(await myListings(agentApi), title), "service in /my-listings").toBeTruthy();
});
