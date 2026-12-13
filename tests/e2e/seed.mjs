// Sets up made-up test people and one test job in the "Test firm" on the live
// project, for the browser tests (owner's yes, 2026-12-12). Safe to run again:
// it finds what's already there. Everyone is @example.test (can't receive
// mail); no real names. Uses SUPABASE_SECRET_KEY from .env.local, on this Mac
// only. Prints the ids the tests need as JSON.
//   node --env-file=.env.local tests/e2e/seed.mjs
import { createClient } from "@supabase/supabase-js";

const FIRM_NAME = "Test firm";
const PEOPLE = [
  { key: "admin", email: "e2e.admin@example.test", name: "Test Admin", role: "admin" },
  { key: "reviewer", email: "e2e.reviewer@example.test", name: "Test Reviewer", role: "reviewer" },
  { key: "tech1", email: "e2e.tech1@example.test", name: "Test Tech One", role: "tech" },
  { key: "tech2", email: "e2e.tech2@example.test", name: "Test Tech Two", role: "tech" },
];
const JOB = { client_name: "E2E Abatement Co (test)", address: "100 Example Way, Testville, MD 20000", state: "MD", job_type: "asbestos_monitoring" };

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

const firm = must(await db.from("firms").select("id").eq("name", FIRM_NAME).single(), "find Test firm");

const ids = {};
for (const p of PEOPLE) {
  // Found by email in profiles (one row per auth user), so it works however many users the project has.
  const found = must(await db.from("profiles").select("id").eq("email", p.email).maybeSingle(), `find ${p.email}`);
  const id = found?.id ?? must(await db.auth.admin.createUser({ email: p.email, email_confirm: true }), `create ${p.email}`).user.id;
  ids[p.key] = id;
  const named = must(await db.from("profiles").upsert({ id, email: p.email, full_name: p.name }).select("id"), `name ${p.email}`);
  if (named.length !== 1) throw new Error(`name ${p.email}: profile not saved`);
  must(await db.from("memberships").upsert({ firm_id: firm.id, user_id: id, role: p.role, active: true }, { onConflict: "firm_id,user_id" }), `membership ${p.email}`);
}

let job = must(await db.from("jobs").select("id").eq("firm_id", firm.id).eq("address", JOB.address).maybeSingle(), "find job");
if (!job) job = must(await db.from("jobs").insert({ ...JOB, firm_id: firm.id, status: "active", created_by: ids.admin }).select("id").single(), "create job");
for (const k of ["tech1", "tech2", "reviewer"]) {
  must(await db.from("job_assignments").upsert({ job_id: job.id, firm_id: firm.id, user_id: ids[k], assigned_by: ids.admin }, { onConflict: "job_id,user_id" }), `assign ${k}`);
}
const material = must(await db.from("job_materials").select("id").eq("job_id", job.id).limit(1), "find material");
if (material.length === 0) {
  must(
    await db.from("job_materials").insert({
      job_id: job.id, firm_id: firm.id, work_area: "Master bedroom closet", material: "Ceiling drywall and joint compound",
      asbestos_content: "2% chrysotile", category: "category_2", locations: "Closet ceiling", quantity: 125, unit: "SF",
      source: "inspection_report", created_by: ids.admin, confirmed_by: ids.admin, confirmed_at: new Date().toISOString(),
    }),
    "add material",
  );
}
console.log(JSON.stringify({ firmId: firm.id, jobId: job.id, users: ids }));
