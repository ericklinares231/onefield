import Link from "next/link";
import { JOB_TYPE_LABEL, ROLE_LABEL } from "@/components/labels";
import { SignOutButton } from "@/components/sign-out-button";
import { OutboxProvider } from "@/components/outbox-provider";
import { WaitingPanel } from "@/components/waiting-panel";
import { claimMyInvitations } from "@/lib/db/invitations";
import { listMyAssignedJobs, takesFieldWork } from "@/lib/db/jobs";
import { listMyFirms } from "@/lib/db/memberships";
import { amIAppOwner } from "@/lib/db/owner";
import { requireUser } from "@/lib/db/session";
import styles from "./home.module.css";
import ui from "@/components/ui.module.css";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import { BrandWordmark } from "@/components/brand-wordmark";
import { OfficeLanding } from "@/components/office-landing";

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { msg } = await searchParams;
  const user = await requireUser();
  // Someone already signed in may have been invited since: accept it now.
  await claimMyInvitations();
  const [firms, myJobs, owner] = await Promise.all([listMyFirms(user.id), listMyAssignedJobs(user.id), amIAppOwner()]);
  const firmName = new Map(firms.map((f) => [f.firmId, f.firmName]));
  const openJobs = myJobs.filter((j) => takesFieldWork(j.status) && firmName.has(j.firmId));
  // An office person of exactly one firm: on a computer, their Dashboard first.
  const officeFirms = firms.filter((f) => f.role === "admin" || f.role === "reviewer");

  // Taps waiting on this phone (offline step A) are sent and listed here too, so
  // sign-out (blocked while any wait) always has a place to send or remove them.
  return (
    <OutboxProvider userId={user.id}>
    <main className={styles.page}>
      <header className={styles.header}>
        <BrandWordmark />
        <SignOutButton className={ui.secondary} />
      </header>

      <WaitingPanel />
      <p className={ui.muted}>
        Signed in as {user.email} · <Link href="/your-name">Your name</Link> · <Link href="/set-password">Password</Link>
      </p>
      {msg === "name-saved" && (
        <Flag kind="ok" role="status">
          Name saved. It prints on your daily logs and under your signature.
        </Flag>
      )}
      {msg === "password-saved" && (
        <Flag kind="ok" role="status">
          Password saved. Next time, sign in with your email and password, or a sign-in link.
        </Flag>
      )}
      {officeFirms.length === 1 && <OfficeLanding dashboardHref={`/firms/${officeFirms[0].firmId}`} />}

      {owner && (
        <Link href="/owner" className={`${ui.secondary} ${f.buttonLink}`}>
          Owner console: customers
        </Link>
      )}

      {openJobs.length > 0 && (
        <section className={styles.section}>
          <h1 className={ui.title}>Your jobs</h1>
          <ul className={styles.list}>
            {openJobs.map((job) => (
              <li key={job.id}>
                <Link href={`/firms/${job.firmId}/jobs/${job.id}`} className={styles.jobCard}>
                  <span className={styles.jobType}>
                    {JOB_TYPE_LABEL[job.jobType]} · {job.state}
                  </span>
                  <span className={styles.firmName}>{job.address}</span>
                  <span className={ui.muted}>
                    {job.clientName} · for {firmName.get(job.firmId)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.section}>
        <h2 className={ui.h2} style={{ margin: "8px 0 0" }}>Your firms</h2>

        {firms.length === 0 ? (
          <Flag kind="info">
            You don&apos;t belong to a firm yet. Ask your firm&apos;s admin to add you.
          </Flag>
        ) : (
          <ul className={styles.list}>
            {firms.map((firm) => (
              <li key={firm.firmId} className={styles.item}>
                <div className={styles.firmInfo}>
                  <span className={styles.firmName}>{firm.firmName}</span>
                  <span className={ui.badge}>{ROLE_LABEL[firm.role]}</span>
                </div>
                <div className={styles.firmInfo}>
                  {firm.role !== "tech" && (
                    <Link href={`/firms/${firm.firmId}`} className={`${ui.secondary} ${f.buttonLink}`}>
                      Dashboard
                    </Link>
                  )}
                  <Link href={`/firms/${firm.firmId}/jobs`} className={`${ui.secondary} ${f.buttonLink}`}>
                    Jobs
                  </Link>
                  {firm.role === "admin" && (
                    <>
                      <Link href={`/firms/${firm.firmId}/team`} className={`${ui.secondary} ${f.buttonLink}`}>
                        Team
                      </Link>
                      <Link href={`/firms/${firm.firmId}/saves`} className={`${ui.secondary} ${f.buttonLink}`}>
                        Save report
                      </Link>
                      <Link href={`/firms/${firm.firmId}/minimums`} className={`${ui.secondary} ${f.buttonLink}`}>
                        Sampling minimums
                      </Link>
                      <Link href={`/firms/${firm.firmId}/report-wording`} className={`${ui.secondary} ${f.buttonLink}`}>
                        Report wording
                      </Link>
                      <Link href={`/firms/${firm.firmId}/worker-data`} className={`${ui.secondary} ${f.buttonLink}`}>
                        Worker data
                      </Link>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
    </OutboxProvider>
  );
}
