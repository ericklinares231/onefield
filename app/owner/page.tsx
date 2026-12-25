import Link from "next/link";
import { notFound } from "next/navigation";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import ui from "@/components/ui.module.css";
import { amIAppOwner, FIRM_STATUSES, listOwnerFirms, listOwnerLog, NEW_FIRM_STATUSES, type OwnerFirm } from "@/lib/db/owner";
import { requireUser } from "@/lib/db/session";
import { changeStatus, createCustomer, inviteAdmin } from "./actions";
import s from "./owner.module.css";

const DONE: Record<string, string> = {
  created: "Firm created. Its admin got a sign-in link (it expires in 7 days).",
  invited: "Admin invited. They got a sign-in link (it expires in 7 days).",
  status: "Status changed. It's in the owner log.",
  resent: "They already had an invitation, so the sign-in link was sent again.",
};
const PROBLEMS: Record<string, string> = {
  "email-failed": "Saved, but the email didn't go out. In a minute, open Manage on the firm and send the invite to the same email again; or they can sign in at the OneField address with that email and join.",
  "email-limited": "Saved, but too many sign-in emails were sent just now. In a few minutes, open Manage and send the invite to the same email again; or they can sign in at the OneField address with that email and join.",
};
// What the actions and the database say when they refuse; anything else in the address is ignored.
const KNOWN = new Set([
  "Type the firm's name.",
  "That email doesn't look right.",
  "Pick pilot, active or test.",
  "No such firm.",
  "Pick a status.",
  "Say why the status changes.",
  "Only the app owner can do this.",
  "Firm name: 1 to 120 characters",
  "A new firm starts as pilot, active or test",
  "That email doesn't look right",
  "That email already has an open invitation",
  "Say why (1 to 200 characters)",
  "No such firm",
]);

const STATUS_LABEL: Record<string, string> = { pilot: "Pilot", active: "Active", suspended: "Suspended", leaving: "Leaving", test: "Test" };

/**
 * The owner console (the app owner only): customer firms as counts and done / not
 * done, a new customer with its first admin, a firm's status, the owner log. Never a
 * firm's jobs, clients, people's names or reports.
 */
export default async function OwnerPage({ searchParams }: PageProps<"/owner">) {
  await requireUser();
  if (!(await amIAppOwner())) notFound();
  const q = await searchParams;
  const [firms, log] = await Promise.all([listOwnerFirms(), listOwnerLog()]);
  const msg = typeof q.msg === "string" ? q.msg : "";
  const problem = msg === "problem" && typeof q.problem === "string" && KNOWN.has(q.problem) ? q.problem : PROBLEMS[msg];

  return (
    <>
      <div className={s.band}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed SVG from public/brand */}
        <img src="/brand/onefield-wordmark-white.svg" alt="OneField" width={150} height={30} />
        <span className={s.badge}>OWNER</span>
        <Link href="/" className={s.bandLink}>
          Back to my firms →
        </Link>
      </div>
      <main className={s.page}>
        <header className={ui.stack}>
          <h1 className={ui.title}>Customers</h1>
          <p className={ui.muted} style={{ margin: 0, maxWidth: 820 }}>
            You see each firm&apos;s name, status, setup and counts. Never their jobs, clients, people&apos;s names or reports. To help a firm with its data, its admin invites you from their Team page and removes you after.
          </p>
        </header>
        {DONE[msg] && <Flag kind="ok">{DONE[msg]}</Flag>}
        {problem && <Flag kind="fix">{problem}</Flag>}

        <div className={s.columns}>
          <section className={s.main} aria-labelledby="firms">
            <h2 id="firms" className={ui.h2}>
              Firms · {firms.length}
            </h2>
            <div className={s.scroll}>
              <table className={ui.table} style={{ width: "100%" }}>
                <thead>
                  <tr>
                    <th scope="col">Firm</th>
                    <th scope="col">Status</th>
                    <th scope="col">People</th>
                    <th scope="col">Setup</th>
                    <th scope="col">Last 30 days</th>
                  </tr>
                </thead>
                <tbody>
                  {firms.map((firm) => (
                    <FirmRow key={firm.firmId} firm={firm} />
                  ))}
                </tbody>
              </table>
            </div>
            <p className={`${ui.muted} ${s.small}`} style={{ margin: 0 }}>
              Nothing is ever deleted. Status is shown here for now; it doesn&apos;t yet lock a firm out.
            </p>
          </section>

          <aside className={s.side}>
            <section className={`${ui.card} ${ui.stack}`} aria-labelledby="new">
              <h2 id="new" className={ui.h2}>
                New customer
              </h2>
              <form action={createCustomer} className={ui.stack}>
                <label htmlFor="name" className={ui.label}>
                  Firm name (as it prints on reports)
                </label>
                <input id="name" name="name" required maxLength={120} className={ui.input} />
                <label htmlFor="email" className={ui.label}>
                  Their first admin&apos;s email
                </label>
                <input id="email" name="email" type="email" required maxLength={254} className={ui.input} />
                <label htmlFor="status" className={ui.label}>
                  Starts as
                </label>
                <select id="status" name="status" defaultValue="pilot" className={ui.input}>
                  {NEW_FIRM_STATUSES.map((v) => (
                    <option key={v} value={v}>
                      {STATUS_LABEL[v]}
                      {v === "test" ? " (not billed, left out of counts)" : ""}
                    </option>
                  ))}
                </select>
                <button type="submit" className={ui.primary}>
                  Create firm and send the invite
                </button>
                <p className={`${ui.muted} ${s.small}`} style={{ margin: 0 }}>
                  They get a sign-in link that expires in 7 days, then invite their own reviewers and techs.
                </p>
              </form>
            </section>

            <section className={`${ui.card} ${ui.stack}`} aria-labelledby="log">
              <h2 id="log" className={ui.h2}>
                Owner log
              </h2>
              {log.length === 0 && <p className={ui.muted}>Nothing yet.</p>}
              {log.slice(0, 20).map((l, i) => (
                <span key={i} className={s.small}>
                  <strong>
                    <LocalTime iso={l.at} withDate />
                  </strong>{" "}
                  · {l.firmName}: {l.detail}
                </span>
              ))}
              <span className={`${ui.muted} ${s.small}`}>Add-only. Every owner action is listed.</span>
            </section>
          </aside>
        </div>
      </main>
    </>
  );
}

function FirmRow({ firm }: { firm: OwnerFirm }) {
  const setupDone = [firm.setup.wording, firm.setup.minimums, firm.setup.signer].filter(Boolean).length;
  const missing = [!firm.setup.wording && "report wording", !firm.setup.minimums && "sample minimums", !firm.setup.signer && "a reviewer's signature"].filter(Boolean);
  return (
    <tr>
      <th scope="row" style={{ textAlign: "left", verticalAlign: "top" }}>
        <div className={ui.stack} style={{ gap: 2 }}>
          <span>{firm.name}</span>
          <span className={`${ui.muted} ${s.small}`} style={{ fontWeight: 400 }}>
            since <LocalTime iso={firm.createdAt} withDate />
          </span>
          <details className={s.manage}>
            <summary>Manage</summary>
            <div className={s.manageForms}>
              <form action={inviteAdmin}>
                <input type="hidden" name="firmId" value={firm.firmId} />
                <label htmlFor={`e-${firm.firmId}`} className={ui.label}>
                  Invite an admin, or send the link again
                </label>
                <input id={`e-${firm.firmId}`} name="email" type="email" required className={ui.input} />
                <button type="submit" className={ui.secondary}>
                  Send the invite
                </button>
              </form>
              <form action={changeStatus}>
                <input type="hidden" name="firmId" value={firm.firmId} />
                <label htmlFor={`s-${firm.firmId}`} className={ui.label}>
                  Status
                </label>
                <select id={`s-${firm.firmId}`} name="status" defaultValue={firm.status} className={ui.input}>
                  {FIRM_STATUSES.map((v) => (
                    <option key={v} value={v}>
                      {STATUS_LABEL[v]}
                    </option>
                  ))}
                </select>
                <label htmlFor={`r-${firm.firmId}`} className={ui.label}>
                  Why
                </label>
                <input id={`r-${firm.firmId}`} name="reason" required maxLength={200} className={ui.input} />
                <button type="submit" className={ui.secondary}>
                  Change status
                </button>
              </form>
            </div>
          </details>
        </div>
      </th>
      <td style={{ verticalAlign: "top" }}>
        <span className={ui.badge}>{STATUS_LABEL[firm.status]}</span>
      </td>
      <td style={{ verticalAlign: "top" }} className={s.small}>
        {firm.admins} admin · {firm.reviewers} reviewer · {firm.techs} tech
        {firm.waitingAdmin && (
          <div className={s.todo}>
            Admin invited: {firm.waitingAdmin.email}, expires <LocalTime iso={firm.waitingAdmin.expiresAt} withDate />
          </div>
        )}
        {firm.admins === 0 && !firm.waitingAdmin && <div className={s.bad}>No admin and no open invite</div>}
      </td>
      <td style={{ verticalAlign: "top" }} className={s.small}>
        {setupDone === 3 ? <span className={s.done}>✓ 3 of 3</span> : <span className={s.todo}>{setupDone} of 3 · needs {missing.join(", ")}</span>}
      </td>
      <td style={{ verticalAlign: "top" }} className={s.small}>
        {firm.last30.visits} visits · {firm.last30.signedLogs} logs signed
        {firm.last30.failedSaves > 0 && <div className={s.bad}>{firm.last30.failedSaves} failed saves</div>}
      </td>
    </tr>
  );
}
