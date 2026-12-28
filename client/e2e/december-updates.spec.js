import { test, expect, propertyPayload, seedSession } from "./support/fixtures.js";
import { RUN_ID } from "./support/env.js";

/** Customer contact on admin posts, product form order, layout price, partner profile, EMI, compass. */
const TAG = `E2E-PW ${RUN_ID} DEC`;
const CUSTOMER = "9000044444";
const contactField = (page) => page.getByLabel("Customer Contact Number").filter({ visible: true });
const shot = (page, name) => process.env.E2E_SHOTS && page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png`, fullPage: true });

async function pick(page, label, option) {
  const main = page.getByRole("main");
  await expect(main.getByLabel(label).filter({ visible: true }).first()).toBeEnabled();
  await main.getByLabel(label).filter({ visible: true }).first().click();
  await page.getByRole("option", { name: option }).filter({ visible: true }).first().click();
}

test("customer contact number: on every posting page for a super admin, never for a partner", async ({ adminPage, browser, agentSession }) => {
  test.slow(); // ten page loads
  // Own context: tabs of one browser share the saved session.
  const context = await browser.newContext();
  const agentPage = await context.newPage();
  await seedSession(agentPage, agentSession);
  for (const path of ["/post-project?type=apartment", "/post-pg", "/post-jv", "/post-product", "/post-service"]) {
    await adminPage.goto(path);
    await expect(contactField(adminPage), `admin ${path}`).toBeVisible({ timeout: 30_000 });
    await agentPage.goto(path);
    await expect(agentPage.getByRole("main").getByRole("textbox").first()).toBeVisible({ timeout: 30_000 });
    await expect(contactField(agentPage), `partner ${path}`).toHaveCount(0);
  }
  await context.close();
});

test("product: price sits below the images, and buyers reach the customer", async ({ adminPage: page, adminApi }) => {
  const title = `${TAG} Sofa`;
  await page.goto("/post-product");
  await expect(page.getByText("Discount Price")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Pricing" })).toHaveCount(0);
  const y = async (l) => (await l.boundingBox()).y;
  const images = await y(page.getByRole("heading", { name: "Product Images" }));
  const price = await y(page.getByLabel("Price (₹)", { exact: true }));
  const unit = await y(page.getByLabel(/^Unit/));
  const add = await y(page.getByRole("button", { name: "Add Another Product" }));
  expect(images < price && price < unit && unit < add, `${images} ${price} ${unit} ${add}`).toBe(true);

  await page.getByLabel(/^Category$/).click();
  await page.getByRole("option").nth(1).click();
  await page.getByLabel(/^Product Name/).fill(title);
  await contactField(page).fill("12345");
  await page.getByRole("button", { name: "Submit Product" }).click();
  await expect(page.getByText(/must be a valid 10-digit mobile/).first()).toBeVisible();
  await contactField(page).fill(CUSTOMER);
  await page.getByRole("button", { name: "Submit Product" }).click();
  await expect(page.getByText("Price is required")).toBeVisible();
  await page.getByLabel("Price (₹)", { exact: true }).fill("15000");
  await shot(page, "product-form");
  await page.getByRole("button", { name: "Submit Product" }).click();
  await expect(page.getByRole("heading", { name: "Product listed!" })).toBeVisible();

  const row = (await adminApi.get("/products")).data.find((p) => p.title === title);
  expect(row).toMatchObject({ price: 15000, discountPrice: null, contactPhone: CUSTOMER, items: [] });
  await page.goto(`/product/${row.slug}`);
  await expect(page.getByRole("link", { name: "Call" })).toHaveAttribute("href", `tel:+91${CUSTOMER}`);
});

test("product: editing an older one keeps its selling price", async ({ agentPage: page, agentApi, guestApi }) => {
  const title = `${TAG} Old Chair`;
  const category = (await guestApi.get("/master/product-categories")).data[0].name;
  const { data } = await agentApi.post("/products", { title, category, price: 900, discountPrice: 700 });
  await page.goto("/agent/listings");
  await page.getByRole("row").filter({ hasText: title }).getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Price (₹)", { exact: true })).toHaveValue("700");
  await dialog.getByLabel("Price (₹)", { exact: true }).fill("650");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toHaveCount(0);
  const saved = (await guestApi.get(`/products/${data.slug}`)).data;
  expect(saved).toMatchObject({ price: 650, discountPrice: null });
});

test("layout: furniture is asked once, the entered price is shown, Call reaches the customer", async ({ adminPage: page, adminApi }) => {
  const title = `${TAG} Layout`;
  const main = page.getByRole("main");
  await page.goto("/post-project");
  await main.getByRole("radio", { name: /Layout/ }).click();
  await contactField(page).fill(CUSTOMER);
  await main.getByLabel(/^Project Title/).fill(title);
  await pick(page, /^District$/, /^Coimbatore/);
  await pick(page, /^City/, /^Coimbatore/);
  await main.getByLabel("Unit Price (₹)").fill("2500");
  await pick(page, /^Per$/, /Sq\. ?Ft/i);
  await main.getByRole("button", { name: "Add site" }).click();
  await main.getByLabel("Site No. *").fill("1");
  await main.getByLabel("Total Price (₹)").fill("875000");
  await expect(main.getByText(/furniture/i).first()).toBeVisible();
  const next = () => main.getByRole("button", { name: /^Continue/ }).click();
  await next();
  await expect(main.getByText("Society", { exact: true })).toBeVisible();
  await expect(main.getByText("Furniture", { exact: true })).toHaveCount(0);
  await next();
  await next();
  await main.getByRole("button", { name: /^Publish Project/ }).click();
  await expect(page.getByText(/published/i).first()).toBeVisible();

  const row = (await adminApi.get("/projects")).data.find((p) => p.title === title);
  expect(row).toMatchObject({ contactPhone: CUSTOMER, whatsappPhone: CUSTOMER, unitPrice: 2500, priceUnit: "per_sqft", priceMin: 875000 });
  await page.goto(`/property/${row.slug}`);
  const aside = page.getByRole("complementary").first();
  await expect(aside.getByText("₹ 2.5 K")).toBeVisible();
  await expect(aside.getByRole("link", { name: "Call" })).toHaveAttribute("href", `tel:+91${CUSTOMER}`);
  await expect(aside.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", new RegExp(`wa\\.me/91${CUSTOMER}`));
  await expect(page.getByText(/≈|\/ cent/)).toHaveCount(0);
  // The cheapest site's total (₹ 8.75 L) must not stand in for the layout's price.
  await expect(page.getByLabel("Loan Amount (₹)")).toHaveValue("");
  await main.getByRole("button", { name: "Compare", exact: true }).click();
  await page.goto("/compare");
  await expect(main.getByText("₹ 2.5 K / sq.ft").first()).toBeVisible();
  await expect(main.getByText("₹ 8.75 L")).toHaveCount(0);
  await shot(page, "layout-page");
});

test("admin edit: the customer number can be changed and cleared", async ({ adminPage: page, adminApi, agentApi }) => {
  const title = `${TAG} House`;
  const { data } = await agentApi.post("/properties", propertyPayload(title));
  const edit = async (phone) => {
    await page.goto("/admin/listings");
    await page.getByPlaceholder("Search title, owner or mobile…").fill(title);
    await page.getByRole("row").filter({ hasText: title }).getByTitle("Edit").click();
    const dialog = page.getByRole("dialog");
    await contactField(dialog).fill(phone);
    for (let i = 0; i < 3; i++) await dialog.getByRole("button", { name: /^Continue/ }).click();
    await dialog.getByRole("button", { name: /^Save Changes/ }).click();
    await expect(dialog).toHaveCount(0);
    return (await adminApi.get(`/properties/${data.slug}`)).data.contactPhone;
  };
  expect(await edit(CUSTOMER)).toBe(CUSTOMER);
  expect(await edit("")).toBe("9000022222"); // back to the partner who owns it
});

test("EMI calculator: on a sale listing, not on a rental", async ({ page, agentApi }) => {
  const sale = (await agentApi.post("/properties", propertyPayload(`${TAG} EMI Sale`))).data;
  const rent = (await agentApi.post("/properties", propertyPayload(`${TAG} EMI Rent`, { listingType: "rent", rentOrLease: "rent", monthlyRent: 15000, price: undefined }))).data;
  await page.goto(`/property/${sale.slug}`);
  await expect(page.getByRole("heading", { name: "EMI / Home Loan Calculator" })).toBeVisible();
  await expect(page.getByLabel("Loan Amount (₹)")).toHaveValue("4500000");
  await expect(page.getByText("₹ 39.1 K")).toBeVisible();
  await shot(page, "emi");
  await page.goto(`/property/${rent.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: /EMI Rent/ })).toBeVisible();
  await expect(page.getByLabel("Loan Amount (₹)")).toHaveCount(0);
});

for (const width of [390, 1366]) {
  test(`partner profile opens without the directory password (${width}px)`, async ({ page, agentSession, agentApi }) => {
    const { id } = (await agentApi.get("/agents/me")).data;
    await agentApi.post("/properties", propertyPayload(`${TAG} Profile ${width}`));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/agents/${id}`);
    const wa = page.getByRole("button", { name: "Share on WhatsApp" });
    const qr = page.getByRole("button", { name: "QR Code" });
    await expect(wa).toBeVisible();
    expect((await wa.boundingBox()).y).toBe((await qr.boundingBox()).y);
    await expect(page.locator('main a[href^="mailto:"]')).toHaveCount(0);

    await expect(page.getByLabel("District")).toHaveCount(0);
    await shot(page, `profile-${width}-closed`);
    await page.getByLabel("Search listings").click();
    await expect(page.getByLabel("District")).toBeVisible();
    await shot(page, `profile-${width}-open`);
    await page.getByRole("button", { name: "Hide filters" }).click();
    await expect(page.getByLabel("District")).toHaveCount(0);
    expect(agentSession.token).toBeTruthy();
  });
}

test("compass follows the phone and crosses north without spinning back", async ({ agentPage: page }) => {
  await page.goto("/agent/compass");
  const face = (deg) => page.evaluate((d) => window.dispatchEvent(
    Object.assign(new Event("deviceorientationabsolute"), { absolute: true, alpha: (360 - d) % 360 })), deg);
  await expect(page.getByRole("img", { name: "Compass" })).toBeVisible();
  await face(90);
  await expect(page.getByText("90° E", { exact: true })).toBeVisible();
  await shot(page, "compass");
  await face(350);
  await expect(page.getByText("350° N", { exact: true })).toBeVisible();
  const turn = () => page.locator("svg[role=img] > g").evaluate((g) => parseFloat(g.style.transform.slice(7)));
  const before = await turn();
  await face(10);
  await expect(page.getByText("10° N", { exact: true })).toBeVisible();
  expect(await turn()).toBeCloseTo(before - 20, 3);
});
