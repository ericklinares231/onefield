// Gives the made-up test people (@example.test, Test firm) a password, so someone
// testing by hand in a browser (e.g. Cowork) can sign in as them; the owner types it.
// Each password is random and new on every run; it's saved only in .env.local on this
// Mac (git-ignored), never printed, never in the repo. Test people only.
//   node --env-file=.env.local scripts/set-test-passwords.mjs
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const PEOPLE = [
  ["E2E_PASSWORD_ADMIN", "e2e.admin@example.test"],
  ["E2E_PASSWORD_REVIEWER", "e2e.reviewer@example.test"],
  ["E2E_PASSWORD_TECH1", "e2e.tech1@example.test"],
  ["E2E_PASSWORD_TECH2", "e2e.tech2@example.test"],
];
const ENV = new URL("../.env.local", import.meta.url);

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
let env = readFileSync(ENV, "utf8");
for (const [name, email] of PEOPLE) {
  if (!email.endsWith("@example.test")) throw new Error("Test people only");
  const { data: p, error } = await db.from("profiles").select("id").eq("email", email).single();
  if (error) throw new Error(`${email}: ${error.message}`);
  const password = randomBytes(15).toString("base64url"); // 20 characters
  const set = await db.auth.admin.updateUserById(p.id, { password });
  if (set.error) throw new Error(`${email}: ${set.error.message}`);
  // They know their password now: the app stops offering to set one.
  const marked = await db.from("profiles").update({ password_set_at: new Date().toISOString() }).eq("id", p.id);
  if (marked.error) throw new Error(`${email}: ${marked.error.message}`);
  const line = `${name}=${password}`;
  env = new RegExp(`^${name}=.*$`, "m").test(env) ? env.replace(new RegExp(`^${name}=.*$`, "m"), line) : `${env.replace(/\n?$/, "\n")}${line}\n`;
}
writeFileSync(ENV, env);
console.log(`Passwords set for ${PEOPLE.length} test people; saved in .env.local as ${PEOPLE.map(([n]) => n).join(", ")}.`);
