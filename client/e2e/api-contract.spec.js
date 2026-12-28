import { test, expect, propertyPayload } from "./support/fixtures.js";
import { AGENT, RUN_ID } from "./support/env.js";

/**
 * API-level data flow and authorization, without the browser. These catch
 * backend regressions quickly and pin down who may read/write what.
 */
test.describe("public read endpoints", () => {
  for (const path of [
    "/properties", "/projects", "/products", "/services",
    "/master/districts", "/master/property-types", "/master/amenities", "/advertisements", "/hero-images",
  ]) {
    test(`GET ${path} → 200 with { success, data }`, async ({ guestApi }) => {
      const res = await guestApi.get(path);
      expect(res.status, JSON.stringify(res.body)?.slice(0, 300)).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body).toHaveProperty("data");
    });
  }

  test("the partner directory needs its password", async ({ guestApi }) => {
    expect((await guestApi.get("/agents")).status).toBe(403);
  });

  test("cities cascade from a district", async ({ guestApi }) => {
    const districts = (await guestApi.get("/master/districts")).data;
    const cbe = districts.find((d) => d.name === "Coimbatore");
    expect(cbe).toBeTruthy();
    expect(cbe.name_ta).toBeTruthy(); // bilingual master data
    const cities = await guestApi.get(`/master/cities/${cbe.id}`);
    expect(cities.status).toBe(200);
    expect(cities.data.map((c) => c.name)).toContain("Coimbatore");
  });
});

test.describe("authentication", () => {
  test("wrong password → 401", async ({ guestApi }) => {
    const res = await guestApi.post("/auth/login", { identifier: AGENT.phone, password: "nope" });
    expect(res.status).toBe(401);
  });

  test("/auth/me returns the signed-in partner with an agent profile", async ({ agentApi }) => {
    const res = await agentApi.get("/auth/me");
    expect(res.status).toBe(200);
    const user = res.data.user ?? res.data;
    expect(user).toMatchObject({ phone: AGENT.phone, role: "agent", hasAgentProfile: true });
  });

  test("protected endpoints reject guests", async ({ guestApi }) => {
    for (const [method, path] of [["get", "/auth/me"], ["get", "/my-listings"], ["post", "/properties"], ["get", "/enquiries/mine"]]) {
      const res = await guestApi[method](path, {});
      expect(res.status, `${method.toUpperCase()} ${path}`).toBe(401);
    }
  });

  test("admin endpoints reject partners", async ({ agentApi }) => {
    for (const path of ["/admin/dashboard", "/admin/listings", "/admin/users"]) {
      const res = await agentApi.get(path);
      expect(res.status, path).toBe(403);
    }
  });

  test("partner-status tells registered and new numbers apart", async ({ guestApi }) => {
    const known = await guestApi.post("/auth/partner-status", { phone: AGENT.phone });
    expect(known.data.registered).toBe(true);
    const unknown = await guestApi.post("/auth/partner-status", { phone: "9000033333" });
    expect(unknown.data.registered).toBe(false);
  });
});

test.describe("property CRUD data flow", () => {
  test.describe.configure({ mode: "serial" });
  const TITLE = `E2E-PW ${RUN_ID} API Flat`;
  let created;

  test("validation: district and city are required", async ({ agentApi }) => {
    const res = await agentApi.post("/properties", { listingType: "buy", title: TITLE });
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.errors ?? {})).toEqual(expect.arrayContaining(["district", "city"]));
  });

  test("validation: unknown listing type is rejected", async ({ agentApi }) => {
    const res = await agentApi.post("/properties", propertyPayload(TITLE, { listingType: "auction" }));
    expect(res.status).toBe(422);
  });

  test("create → visible in public list, by slug and in my-listings", async ({ agentApi, guestApi }) => {
    const res = await agentApi.post("/properties", propertyPayload(TITLE, { bedrooms: 3, price: 7_000_000 }));
    expect(res.status).toBe(200);
    created = res.data;
    expect(created).toMatchObject({ status: "active", bhk: [3], priceMin: 7_000_000 });

    const bySlug = await guestApi.get(`/properties/${created.slug}`);
    expect(bySlug.data).toMatchObject({ id: created.id, title: TITLE, publicId: created.publicId });

    const list = await guestApi.get("/properties?district=Coimbatore&limit=100");
    expect(list.data.map((p) => p.id)).toContain(created.id);

    const mine = await agentApi.get("/my-listings");
    expect(mine.data.map((p) => p.id)).toContain(created.id);
  });

  test("a second post with the same title gets a distinct slug", async ({ agentApi }) => {
    const dup = await agentApi.post("/properties", propertyPayload(TITLE));
    expect(dup.status).toBe(200);
    expect(dup.data.slug).not.toBe(created.slug);
    expect((await agentApi.del(`/properties/${dup.data.id}`)).status).toBe(200);
  });

  test("update by owner is reflected on read", async ({ agentApi, guestApi }) => {
    const res = await agentApi.put(`/properties/${created.id}`, { ...propertyPayload(TITLE), price: 7_500_000, description: "Updated by e2e" });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const read = await guestApi.get(`/properties/${created.slug}`);
    expect(read.data.priceMin).toBe(7_500_000);
    expect(read.data.description).toBe("Updated by e2e");
  });

  test("guests cannot update or delete it", async ({ guestApi }) => {
    expect((await guestApi.put(`/properties/${created.id}`, { title: "hijack" })).status).toBe(401);
    expect((await guestApi.del(`/properties/${created.id}`)).status).toBe(401);
  });

  test("admin can feature it and it shows as featured", async ({ adminApi, guestApi }) => {
    const res = await adminApi.post(`/admin/listings/property/${created.id}/feature`, { featured: true });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const read = await guestApi.get(`/properties/${created.slug}`);
    expect(read.data.featured).toBe(true);
  });

  test("delete → 404 by slug, gone from lists", async ({ agentApi, guestApi }) => {
    expect((await agentApi.del(`/properties/${created.id}`)).status).toBe(200);
    expect((await guestApi.get(`/properties/${created.slug}`)).status).toBe(404);
    const list = await guestApi.get("/properties?district=Coimbatore&limit=100");
    expect(list.data.map((p) => p.id)).not.toContain(created.id);
    const mine = await agentApi.get("/my-listings");
    expect(mine.data.map((p) => p.id)).not.toContain(created.id);
  });
});

test.describe("enquiry endpoint", () => {
  test("rejects an enquiry for a listing that doesn't exist", async ({ guestApi }) => {
    const res = await guestApi.post("/enquiries", {
      listingType: "property", listingId: 999_999_999, name: "E2E", phone: "9000044444",
    });
    expect([404, 422]).toContain(res.status);
  });

  test("rejects a malformed phone", async ({ guestApi }) => {
    const props = (await guestApi.get("/properties?limit=1")).data;
    test.skip(!props.length, "no public property to enquire on");
    const res = await guestApi.post("/enquiries", {
      listingType: "property", listingId: props[0].id, name: "E2E", phone: "12345",
    });
    expect(res.status).toBe(422);
  });
});
