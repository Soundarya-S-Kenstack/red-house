import fs from "node:fs";
import { db, STATE_DIR } from "./support/db.js";

export default async function globalTeardown() {
  const file = `${STATE_DIR}/wa-baseline.txt`;
  const before = fs.existsSync(file) ? Number(fs.readFileSync(file, "utf8")) : null;
  const after = db("wa-max").max;
  const result = db("teardown");
  if (fs.existsSync(file)) fs.unlinkSync(file);
  console.log(`[e2e] cleaned ${JSON.stringify(result.cleaned)}; WhatsApp restored: ${JSON.stringify(result.whatsappRestored)}`);
  if (before !== null && after > before) {
    // Something reached the gateway client despite it being switched off.
    throw new Error(`[e2e] ${after - before} WhatsApp message(s) were logged during the run — check whatsapp_messages id > ${before}`);
  }
}
