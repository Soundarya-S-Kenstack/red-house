import { test, expect, propertyPayload } from "./support/fixtures.js";
import { RUN_ID } from "./support/env.js";

/**
 * Create → Read → Update → Delete for every listing kind, through the real
 * panel UIs. Create goes through the API (posting UIs are covered by
 * posting-modal.spec.js); Read, Update and Delete go through the tables:
 *
 *   Partner "My Listings": Edit (full posting form / full product-service form)
 *                          and Delete, for property, project, product, service
 *   Super admin "Listings": Edit (full form) and Delete
 *
 * Every row is created by the e2e partner, so globalTeardown removes leftovers.
 */
test.describe.configure({ mode: "serial" });

const TAG = `E2E-PW ${RUN_ID} CRUD`;
const created = {}; // kind → { id, title }

const KINDS = {
  property: { endpoint: "/properties", titleKey: "title" },
  project: { endpoint: "/projects", titleKey: "title" },
  product: { endpoint: "/products", titleKey: "title" },
  service: { endpoint: "/services", titleKey: "businessName" },
};

async function firstCategory(api, path) {
  const res = await api.get(path);
  return (Array.isArray(res.data) ? res.data : [])[0]?.name;
}

/** The partner's own row for `id` of `kind`, or undefined. */
async function mine(agentApi, kind, id) {
  const res = await agentApi.get("/my-listings");
  const rows = Array.isArray(res.data) ? res.data : res.data?.data || [];
  return rows.find((r) => r.listingKind === kind && r.id === id);
}

const rowFor = (page, text) => page.getByRole("row").filter({ hasText: text });

test("create: partner creates one listing of each kind", async ({ agentApi, guestApi }) => {
  const productCat = await firstCategory(guestApi, "/master/product-categories");
  const serviceCat = await firstCategory(guestApi, "/master/service-categories");
  const payloads = {
    property: propertyPayload(`${TAG} Property`),
    project: { title: `${TAG} Project`, type: "Layout", district: "Coimbatore", city: "Coimbatore" },
    product: { title: `${TAG} Product`, category: productCat, price: 12000 },
    service: { businessName: `${TAG} Service`, category: serviceCat, district: "Coimbatore", city: "Coimbatore", description: "CRUD e2e service" },
  };
  for (const [kind, { endpoint, titleKey }] of Object.entries(KINDS)) {
    const res = await agentApi.post(endpoint, payloads[kind]);
    expect(res.status, `${kind}: ${JSON.stringify(res.body)}`).toBe(200);
    created[kind] = { id: res.data.id, title: res.data[titleKey] };
  }
});

test("read: every kind shows in the partner's My Listings table", async ({ agentPage: page }) => {
  await page.goto("/agent/listings");
  for (const { title } of Object.values(created)) {
    await expect(rowFor(page, title)).toBeVisible();
  }
});

test("update: property and project via the full posting form", async ({ agentPage: page, agentApi }) => {
  const titleField = { property: "Listing Title (optional)", project: "Project Title *" };
  for (const kind of ["property", "project"]) {
    const { id, title } = created[kind];
    const renamed = `${title} edited`;
    await page.goto("/agent/listings");
    await rowFor(page, title).getByRole("button", { name: "Edit" }).click();

    // Edit opens the posting wizard on its own page, every field filled in.
    await expect(page).toHaveURL(new RegExp(`/edit-listing/${kind}/`));
    const field = page.getByLabel(titleField[kind]);
    await expect(field).toHaveValue(title);
    await field.fill(renamed);

    // Walk the steps unchanged; the last one saves.
    const save = page.getByRole("button", { name: /^Save Changes/ });
    for (let i = 0; i < 6 && !(await save.isVisible()); i++) {
      await page.getByRole("button", { name: /^Continue/ }).click();
    }
    await save.click();

    await expect(page.getByText("Listing updated")).toBeVisible();
    await expect(page).toHaveURL(/\/agent\/listings$/);
    await expect(rowFor(page, renamed)).toBeVisible();
    const row = await mine(agentApi, kind, id);
    expect(row?.title, `${kind} title saved`).toBe(renamed);
    // A no-change pass through the form must not drop what was posted.
    if (kind === "property") expect(Number(row?.priceMin ?? row?.price), "price kept").toBe(4_500_000);
    created[kind].title = renamed;
  }
});

test("update: product and service via the full form", async ({ agentPage: page, agentApi }) => {
  const fields = { product: /^Product Name/, service: /^Business \/ Service Name/ };
  for (const kind of ["product", "service"]) {
    const { id, title } = created[kind];
    const renamed = `${title} edited`;
    await page.goto("/agent/listings");
    await rowFor(page, title).getByRole("button", { name: "Edit" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel(fields[kind])).toHaveValue(title);
    await dialog.getByLabel(fields[kind]).fill(renamed);
    await dialog.getByRole("button", { name: "Save changes" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(rowFor(page, renamed)).toBeVisible();
    const row = await mine(agentApi, kind, id);
    expect(JSON.stringify(row), `${kind} name saved`).toContain(renamed);
    created[kind].title = renamed;
  }
});

test("update: super admin edits the property through the full form", async ({ adminPage: page, agentApi }) => {
  const { id, title } = created.property;
  const renamed = `${title} by admin`;
  await page.goto("/admin/listings");
  await page.getByPlaceholder("Search title, owner or mobile…").fill(title);
  await rowFor(page, title).getByTitle("Edit").click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Listing Title (optional)")).toHaveValue(title);
  await dialog.getByLabel("Listing Title (optional)").fill(renamed);
  // Walk the wizard to its last step and save.
  for (let i = 0; i < 3; i++) await dialog.getByRole("button", { name: /^Continue/ }).click();
  await dialog.getByRole("button", { name: /^Save Changes/ }).click();

  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await mine(agentApi, "property", id))?.title).toBe(renamed);
  created.property.title = renamed;
});

test("delete: partner deletes project, product and service from My Listings", async ({ agentPage: page, agentApi }) => {
  for (const kind of ["project", "product", "service"]) {
    const { id, title } = created[kind];
    await page.goto("/agent/listings");
    page.once("dialog", (d) => d.accept());
    await rowFor(page, title).getByRole("button", { name: "Delete" }).click();
    await expect(rowFor(page, title)).toHaveCount(0);
    expect(await mine(agentApi, kind, id), `${kind} gone from /my-listings`).toBeUndefined();
  }
});

test("delete: super admin deletes the property from Listings", async ({ adminPage: page, agentApi }) => {
  const { id, title } = created.property;
  await page.goto("/admin/listings");
  await page.getByPlaceholder("Search title, owner or mobile…").fill(title);
  page.once("dialog", (d) => d.accept());
  await rowFor(page, title).getByTitle("Delete").click();
  await expect(page.getByText("Listing deleted")).toBeVisible();
  await expect(rowFor(page, title)).toHaveCount(0);
  expect(await mine(agentApi, "property", id)).toBeUndefined();
});
