import fs from "node:fs";
import { db, STATE_DIR } from "./support/db.js";
import { API_URL } from "./support/env.js";

export default async function globalSetup() {
  const res = await fetch(`${API_URL}/master/districts`).catch(() => null);
  if (!res || !res.ok) {
    throw new Error(`API not reachable at ${API_URL} — start Apache and MySQL in XAMPP first.`);
  }
  const setup = db("setup");
  // Baseline for the "nothing was sent" guard in globalTeardown.
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(`${STATE_DIR}/wa-baseline.txt`, String(db("wa-max").max));
  console.log(`[e2e] accounts ready; WhatsApp gateway rows disabled: ${JSON.stringify(setup.whatsappDisabled)}`);
}
