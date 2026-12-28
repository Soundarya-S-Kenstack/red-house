import { test as base, expect } from "@playwright/test";
import { API_URL, ADMIN, AGENT } from "./env.js";

/**
 * Endpoints that send real SMS / WhatsApp to real people. Every browser
 * context answers them with canned JSON unless a test overrides the route
 * (page-level routes win over these context-level ones).
 */
const REAL_SEND = [
  "**/api/auth/otp/request",
  "**/api/auth/mobile-otp/request",
  "**/api/otp/send",
  "**/api/search-leads",
  "**/api/share/whatsapp/**",
  "**/api/agents/me/delete-otp",
  "**/api/admin/whatsapp-config/test",
];

/** Logs in through the API and returns { user, token }. */
export async function apiLogin(request, identifier, password) {
  const res = await request.post(`${API_URL}/auth/login`, { data: { identifier, password } });
  expect(res.ok(), `login ${identifier}: ${res.status()} ${await res.text()}`).toBeTruthy();
  const { data } = await res.json();
  return { user: data.user, token: data.access_token };
}

/** Thin authenticated API client used to arrange / verify data. */
export function apiClient(request, token) {
  const call = async (method, path, data) => {
    const res = await request.fetch(`${API_URL}${path}`, {
      method,
      data,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      failOnStatusCode: false,
    });
    const body = await res.json().catch(() => null);
    return { status: res.status(), body, data: body?.data };
  };
  return {
    get: (p) => call("GET", p),
    post: (p, d) => call("POST", p, d),
    put: (p, d) => call("PUT", p, d),
    del: (p) => call("DELETE", p),
  };
}

/** Puts a session where the SPA restores it from (zustand persist). */
export async function seedSession(page, session) {
  await page.addInitScript((s) => {
    localStorage.setItem(
      "cholan.auth",
      JSON.stringify({ state: { user: s.user, accessToken: s.token, isAuthed: true }, version: 0 })
    );
  }, session);
}

export const test = base.extend({
  context: async ({ context }, use) => {
    for (const pattern of REAL_SEND) {
      await context.route(pattern, (route) =>
        route.fulfill({ json: { success: true, message: "OK (e2e stub)", data: { sent: true, id: 0 } } })
      );
    }
    // Opening a WhatsApp chat is harmless but external — keep runs offline.
    await context.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => route.abort());
    await use(context);
  },

  agentSession: async ({ request }, use) => use(await apiLogin(request, AGENT.phone, AGENT.password)),
  adminSession: async ({ request }, use) => use(await apiLogin(request, ADMIN.email, ADMIN.password)),

  agentApi: async ({ request, agentSession }, use) => use(apiClient(request, agentSession.token)),
  adminApi: async ({ request, adminSession }, use) => use(apiClient(request, adminSession.token)),
  guestApi: async ({ request }, use) => use(apiClient(request, null)),

  /** A page already signed in as the e2e Channel Partner. */
  agentPage: async ({ context, agentSession }, use) => {
    const page = await context.newPage();
    await seedSession(page, agentSession);
    await use(page);
  },
  /** A page already signed in as the e2e Super Admin. */
  adminPage: async ({ context, adminSession }, use) => {
    const page = await context.newPage();
    await seedSession(page, adminSession);
    await use(page);
  },
});

export { expect };

/** Minimal valid "Sell" apartment, published straight away (no approval). */
export function propertyPayload(title, overrides = {}) {
  return {
    listingType: "buy",
    category: "residential",
    title,
    type: "Apartment",
    district: "Coimbatore",
    city: "Coimbatore",
    price: 4_500_000,
    bedrooms: 2,
    area: 1100,
    areaUnit: "sqft",
    description: `${title} — created by the Playwright e2e suite.`,
    ...overrides,
  };
}
