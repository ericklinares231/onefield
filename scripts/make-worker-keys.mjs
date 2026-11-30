// Makes the two server secrets for personal-sample worker data
// (WORKER_DATA_KEY, WORKER_MATCH_KEY: 32 random bytes each, base64) and adds
// them to .env.local if they aren't there yet. Prints nothing secret.
// Then copy both values into Vercel (Project → Settings → Environment
// Variables, Production and Preview) and into your password manager.
// Never make new ones once worker data is saved: old data couldn't be read.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, appendFileSync } from "node:fs";

const file = ".env.local";
const text = existsSync(file) ? readFileSync(file, "utf8") : "";
const added = [];
for (const name of ["WORKER_DATA_KEY", "WORKER_MATCH_KEY"]) {
  if (new RegExp(`^${name}=.+`, "m").test(text)) continue;
  appendFileSync(file, `${text.endsWith("\n") || text === "" ? "" : "\n"}${name}=${randomBytes(32).toString("base64")}\n`);
  added.push(name);
}
console.log(added.length ? `Added to ${file}: ${added.join(", ")}` : `${file} already has both keys; nothing changed.`);
