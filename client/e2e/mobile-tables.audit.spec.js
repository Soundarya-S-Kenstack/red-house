import fs from "node:fs";
import { test, expect, propertyPayload } from "./support/fixtures.js";
import { RUN_ID } from "./support/env.js";

/**
 * Audit (not a regression spec): opens every panel page that renders a table
 * at a 390px phone width and records, per page, whether the PAGE scrolls
 * sideways and how each table fits its container. Writes
 * e2e/.results/mobile-tables.json plus a screenshot per page.
 */
test.describe.configure({ mode: "serial", timeout: 300_000 });
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const OUT = "e2e/.results/mobile-tables";
const AGENT_PAGES = ["/agent/listings", "/agent/listings/properties", "/agent/listings/projects", "/agent/listings/products",
  "/agent/listings/services", "/agent/enquiries", "/agent/report", "/agent"];
const ADMIN_PAGES = ["/admin", "/admin/listings", "/admin/listings/properties", "/admin/listings/projects", "/admin/listings/pg",
  "/admin/listings/jv", "/admin/listings/products", "/admin/listings/services", "/admin/enquiries", "/admin/agents",
  "/admin/advertisements", "/admin/whatsapp", "/admin/master", "/admin/reports", "/admin/hero-banner", "/admin/settings"];

const results = [];

async function measure(page, path, who) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(600);
  const m = await page.evaluate(() => {
    const doc = document.documentElement;
    const tables = [...document.querySelectorAll("table")].map((t) => {
      // Nearest ancestor that scrolls horizontally.
      let el = t.parentElement, scroller = null;
      while (el && el !== document.body) {
        const ox = getComputedStyle(el).overflowX;
        if (ox === "auto" || ox === "scroll") { scroller = el; break; }
        el = el.parentElement;
      }
      const cols = t.querySelectorAll("thead th").length || t.querySelector("tr")?.children.length || 0;
      return {
        cols,
        rows: t.querySelectorAll("tbody tr").length,
        tableWidth: Math.round(t.scrollWidth),
        visibleWidth: Math.round(scroller ? scroller.clientWidth : t.getBoundingClientRect().width),
        inScrollBox: !!scroller,
        hiddenPx: scroller ? Math.max(0, scroller.scrollWidth - scroller.clientWidth) : 0,
      };
    });
    return { pageOverflowPx: Math.max(0, doc.scrollWidth - doc.clientWidth), tables };
  });
  const name = `${who}${path.replace(/\//g, "_")}`;
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
  results.push({ who, path, ...m });
}

test("seed one listing of each kind", async ({ agentApi }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const r = await agentApi.post("/properties", propertyPayload(`E2E-PW ${RUN_ID} Mobile audit apartment with a long title`));
  expect(r.status).toBe(200);
  await agentApi.post("/projects", { title: `E2E-PW ${RUN_ID} Mobile audit project`, type: "Layout", district: "Coimbatore", city: "Coimbatore" });
});

test("partner pages", async ({ agentPage: page }) => {
  for (const p of AGENT_PAGES) await measure(page, p, "agent");
  fs.writeFileSync("e2e/.results/mobile-tables.json", JSON.stringify(results, null, 2));
});

test("admin pages", async ({ adminPage: page }) => {
  for (const p of ADMIN_PAGES) await measure(page, p, "admin");
  fs.writeFileSync("e2e/.results/mobile-tables.json", JSON.stringify(results, null, 2));
});
