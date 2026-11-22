import Link from "next/link";
import { claimMyInvitations } from "@/lib/db/invitations";
import { requireUser } from "@/lib/db/session";
import { listMyFirms, type Role } from "@/lib/db/memberships";
import styles from "./home.module.css";

const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  reviewer: "Reviewer",
  tech: "Field tech",
};

export default async function HomePage() {
  const user = await requireUser();
  // Someone already signed in may have been invited since: accept it now.
  await claimMyInvitations();
  const firms = await listMyFirms(user.id);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <span className={styles.brand}>OneField</span>
        <form action="/auth/signout" method="post">
          <button type="submit" className={styles.signOut}>
            Sign out
          </button>
        </form>
      </header>

      <section className={styles.section}>
        <p className={styles.muted}>Signed in as {user.email}</p>
        <h1 className={styles.title}>Your firms</h1>

        {firms.length === 0 ? (
          <p className={styles.notice}>
            You don&apos;t belong to a firm yet. Ask your firm&apos;s admin to add you.
          </p>
        ) : (
          <ul className={styles.list}>
            {firms.map((firm) => (
              <li key={firm.firmId} className={styles.item}>
                <div className={styles.firmInfo}>
                  <span className={styles.firmName}>{firm.firmName}</span>
                  <span className={styles.role}>{ROLE_LABEL[firm.role]}</span>
                </div>
                {firm.role === "admin" && (
                  <Link href={`/firms/${firm.firmId}/team`} className={styles.teamLink}>
                    Team
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
