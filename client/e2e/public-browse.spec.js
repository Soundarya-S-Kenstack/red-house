import { test, expect, propertyPayload } from "./support/fixtures.js";
import { RUN_ID } from "./support/env.js";

/**
 * Visitor-side state that lives in the browser: favorites and compare (both
 * persisted to localStorage), plus the hero search hand-off to results.
 */
test.describe.configure({ mode: "serial" });

const A = `E2E-PW ${RUN_ID} Browse One`;
const B = `E2E-PW ${RUN_ID} Browse Two`;
const created = [];

const cardFor = (page, title) =>
  page.locator("div")
    .filter({ has: page.getByRole("heading", { level: 3, name: title }) })
    .filter({ has: page.getByRole("button", { name: /compare/i }) })
    .filter({ has: page.getByRole("button", { name: /^(Save|Remove favorite)$/ }) })
    .last();

test("arrange: two published listings", async ({ agentApi }) => {
  for (const [title, price] of [[A, 3_100_000], [B, 6_400_000]]) {
    const res = await agentApi.post("/properties", propertyPayload(title, { price }));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    created.push(res.data);
  }
});

test("saving a listing adds it to Favorites, and it persists", async ({ page }) => {
  await page.goto("/buy");
  const card = cardFor(page, A);
  await card.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved to favorites")).toBeVisible();
  await expect(card.getByRole("button", { name: "Remove favorite" })).toBeVisible();

  await page.goto("/favorites");
  await expect(page.getByRole("heading", { level: 3, name: A })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: B })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { level: 3, name: A })).toBeVisible();

  // Un-save from the favorites page.
  await cardFor(page, A).getByRole("button", { name: "Remove favorite" }).click();
  await expect(page.getByRole("heading", { level: 3, name: A })).toHaveCount(0);
});

test("compare: pick two listings and compare them side by side", async ({ page }) => {
  await page.goto("/buy");
  await cardFor(page, A).getByRole("button", { name: "Add to compare" }).click();
  await cardFor(page, B).getByRole("button", { name: "Add to compare" }).click();
  await expect(cardFor(page, A).getByRole("button", { name: "Remove from compare" })).toBeVisible();

  await page.getByRole("link", { name: "Compare (2)" }).click();
  await expect(page).toHaveURL(/\/compare/);
  await expect(page.getByText(A).first()).toBeVisible();
  await expect(page.getByText(B).first()).toBeVisible();
  await expect(page.getByText("₹ 31 L").first()).toBeVisible();
  await expect(page.getByText("₹ 64 L").first()).toBeVisible();
});

test("hero search: Sell + Coimbatore lands on results that include the listing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sell", exact: true }).click();
  await page.getByRole("button", { name: /^District/ }).click();
  await page.getByRole("option", { name: /^Coimbatore/ }).or(page.getByRole("button", { name: /^Coimbatore/ })).first().click();
  await page.getByRole("button", { name: "Search", exact: true }).click();

  // Searching a district asks for the visitor's phone ("Channel Partner
  // Assistance"). Submitting POSTs /search-leads, which in real life texts
  // every partner serving the area — stubbed in fixtures, so only the
  // payload is checked here.
  const gate = page.getByRole("dialog").filter({ hasText: "Get Channel Partner Assistance" });
  await expect(gate).toBeVisible();
  await expect(gate.getByRole("button", { name: "Get Expert Connect" })).toBeDisabled();
  await gate.getByRole("textbox", { name: "Your name (optional)" }).fill("E2E Searcher");
  await gate.getByRole("textbox", { name: "10-digit mobile number" }).fill("9000044444");
  const [lead] = await Promise.all([
    page.waitForRequest((r) => r.url().endsWith("/api/search-leads") && r.method() === "POST"),
    gate.getByRole("button", { name: "Get Expert Connect" }).click(),
  ]);
  expect(lead.postDataJSON()).toMatchObject({ phone: "9000044444" });
  expect(JSON.stringify(lead.postDataJSON())).toContain("Coimbatore");

  await expect(page).toHaveURL(/district=Coimbatore/);
  await expect(page.getByRole("heading", { level: 3, name: A })).toBeVisible();
});

test("cleanup: remove the browse listings", async ({ agentApi }) => {
  for (const l of created) expect((await agentApi.del(`/properties/${l.id}`)).status).toBe(200);
});
