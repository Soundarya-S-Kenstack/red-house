/** Shared constants for the e2e suite. Accounts are created by db.php setup. */
export const API_URL = process.env.E2E_API_URL || "http://localhost/cholanproperties/server/public/api";

export const ADMIN = { email: "e2e.admin@redhouse.test", password: "E2e-Admin#2026", name: "E2E Admin" };
export const AGENT = { phone: "9000022222", email: "e2e.agent@redhouse.test", password: "E2e-Agent#2026", agency: "E2E Realty" };
/** A phone with no partner profile — used for the "new partner" redirect. */
export const NEW_PHONE = "9000033333";
/** Phone used for guest enquiries (cleaned up by teardown). */
export const ENQUIRY_PHONE = "9000044444";

/** Unique per run so specs never match leftovers from older runs. */
export const RUN_ID = process.env.E2E_RUN_ID || String(Date.now()).slice(-6);
