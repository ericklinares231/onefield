// The second made-up firm ("Test firm two") and its people, for the browser tests that
// prove one firm can't reach another's records (other-firm.spec.mjs). Made once on the
// live project and found again on later runs, like seed.mjs; @example.test people only.
import { admin } from "./helpers.mjs";

const PEOPLE = [
  { email: "e2e.two.admin@example.test", name: "Test Admin Two", role: "admin" },
  { email: "e2e.two.tech@example.test", name: "Test Tech of Firm Two", role: "tech" },
];
const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

/** The second firm's id and its people's emails; makes whatever isn't there yet. */
export async function secondFirm() {
  const name = "Test firm two";
  const firm =
    must(await admin.from("firms").select("id").eq("name", name).maybeSingle(), "find Test firm two") ??
    must(await admin.from("firms").insert({ name }).select("id").single(), "make Test firm two");
  for (const p of PEOPLE) {
    const found = must(await admin.from("profiles").select("id").eq("email", p.email).maybeSingle(), `find ${p.email}`);
    const id = found?.id ?? must(await admin.auth.admin.createUser({ email: p.email, email_confirm: true }), `create ${p.email}`).user.id;
    must(await admin.from("profiles").upsert({ id, email: p.email, full_name: p.name }), `name ${p.email}`);
    must(await admin.from("memberships").upsert({ firm_id: firm.id, user_id: id, role: p.role, active: true }, { onConflict: "firm_id,user_id" }), `membership ${p.email}`);
  }
  return { firmId: firm.id, people: PEOPLE.map((p) => p.email) };
}
