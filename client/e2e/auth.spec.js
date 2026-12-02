import { test, expect } from "./support/fixtures.js";
import { db } from "./support/db.js";
import { ADMIN, AGENT, NEW_PHONE } from "./support/env.js";

/**
 * Sign-in flows and route guards.
 *
 * Partner login is OTP-only and /auth/otp/request sends a real SMS, so the
 * request is intercepted: the test plants a known code in otp_codes and the
 * real /auth/otp/verify then checks it.
 */
async function interceptOtp(page, phone, code) {
  await page.route("**/api/auth/otp/request", async (route) => {
    db("seed-otp", phone, code);
    await route.fulfill({ json: { success: true, data: { sent: true, expires_in: 600 } } });
  });
}

async function openPartnerLogin(page) {
  await page.goto("/");
  await page.getByRole("banner").getByRole("button", { name: "Login" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Sign in to your account" })).toBeVisible();
  return dialog;
}

test.describe("Channel Partner OTP login", () => {
  test("valid OTP signs the partner in and lands on the partner home", async ({ page }) => {
    await interceptOtp(page, AGENT.phone, "246810");
    const dialog = await openPartnerLogin(page);

    await dialog.getByLabel("Mobile number").fill(AGENT.phone);
    await dialog.getByRole("button", { name: /Send OTP/ }).click();
    await dialog.getByLabel("One-time password").fill("246810");
    await dialog.getByRole("button", { name: "Verify & Sign in" }).click();

    await expect(page).toHaveURL(/\/agent\/offerings$/);
    // Session is persisted where the SPA restores it from.
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("cholan.auth") || "{}"));
    expect(stored.state?.isAuthed).toBe(true);
    expect(stored.state?.user?.phone).toBe(AGENT.phone);

    // Survives a reload.
    await page.goto("/agent");
    await expect(page.getByText("Total Listings")).toBeVisible();
  });

  test("wrong OTP is rejected with an error and no session", async ({ page }) => {
    await interceptOtp(page, AGENT.phone, "135791");
    const dialog = await openPartnerLogin(page);

    await dialog.getByLabel("Mobile number").fill(AGENT.phone);
    await dialog.getByRole("button", { name: /Send OTP/ }).click();
    await dialog.getByLabel("One-time password").fill("000000");
    await dialog.getByRole("button", { name: "Verify & Sign in" }).click();

    await expect(dialog.getByText(/invalid|incorrect|expired|wrong/i)).toBeVisible();
    const stored = await page.evaluate(() => localStorage.getItem("cholan.auth"));
    expect(stored ? JSON.parse(stored).state?.isAuthed : false).toBeFalsy();
  });

  test("invalid phone number is caught client-side, nothing is sent", async ({ page }) => {
    let otpRequests = 0;
    await page.route("**/api/auth/otp/request", (r) => { otpRequests++; return r.fulfill({ json: { success: true, data: {} } }); });
    const dialog = await openPartnerLogin(page);

    await dialog.getByLabel("Mobile number").fill("12345");
    await dialog.getByRole("button", { name: /Send OTP/ }).click();

    await expect(dialog.getByText("Enter a valid 10-digit Indian phone number.")).toBeVisible();
    expect(otpRequests).toBe(0);
  });

  test("a number that is not a partner yet goes to registration with the phone prefilled", async ({ page }) => {
    const dialog = await openPartnerLogin(page);
    await dialog.getByLabel("Mobile number").fill(NEW_PHONE);
    await dialog.getByRole("button", { name: /Send OTP/ }).click();

    await expect(page).toHaveURL(new RegExp(`/become-agent\\?phone=${NEW_PHONE}`));
    await expect(page.locator(`input[value="${NEW_PHONE}"]`).first()).toBeVisible();
  });
});

test.describe("Admin password login", () => {
  test("wrong password shows an error and stays on the login page", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(ADMIN.email);
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: /sign in|login/i }).click();

    await expect(page.getByText(/invalid|incorrect|failed/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("a partner's credentials are refused admin access", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(AGENT.email);
    await page.getByLabel("Password", { exact: true }).fill(AGENT.password);
    await page.getByRole("button", { name: /sign in|login/i }).click();

    await expect(page.getByText("This account doesn’t have admin access.")).toBeVisible();
  });

  test("correct credentials open the dashboard, logout ends the session", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(ADMIN.email);
    await page.getByLabel("Password", { exact: true }).fill(ADMIN.password);
    await page.getByRole("button", { name: /sign in|login/i }).click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: /Welcome back, E2E/ })).toBeVisible();

    await page.getByRole("button", { name: "Logout" }).click();
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });
});

test.describe("Route guards", () => {
  test("guest opening the partner panel is asked to sign in", async ({ page }) => {
    await page.goto("/agent/listings");
    await expect(page.getByRole("heading", { name: "Channel Partner Login Required" })).toBeVisible();
  });

  test("guest opening a post-listing page is asked to sign in", async ({ page }) => {
    await page.goto("/post-property");
    await expect(page.getByRole("heading", { name: "Channel Partner Login Required" })).toBeVisible();
  });

  test("guest opening the admin panel is redirected to admin login", async ({ page }) => {
    await page.goto("/admin/listings");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("partner opening the admin panel sees Access denied", async ({ agentPage: page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("partner can open their own panel", async ({ agentPage: page }) => {
    await page.goto("/agent");
    await expect(page.getByText("Total Listings")).toBeVisible();
    await expect(page.getByRole("banner").getByText(AGENT.agency)).toBeVisible();
  });
});
