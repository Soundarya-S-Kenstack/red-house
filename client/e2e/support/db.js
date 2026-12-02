import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PHP = process.env.E2E_PHP_BIN || "C:/xampp/php/php.exe";
const SCRIPT = path.join(here, "db.php");
export const STATE_DIR = path.join(here, "..", ".state");

/** Runs a db.php command and returns its parsed JSON output. */
export function db(...args) {
  const out = execFileSync(PHP, [SCRIPT, ...args.map(String)], { encoding: "utf8" });
  return JSON.parse(out.trim().split("\n").pop());
}
