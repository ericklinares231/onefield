import Link from "next/link";
import styles from "@/components/ui.module.css";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { getTeam } from "@/lib/db/team";
import { QuickJobForm } from "./quick-job-form";

/** Quick job: type the job in one line, check what was read, create it (office only). */
export default async function QuickJobPage({ params }: PageProps<"/firms/[firmId]/jobs/new/quick">) {
  const { firmId } = await params;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  const team = await getTeam(firmId);
  // Active members always have a profile (getTeam fails loudly otherwise).
  const people = team.members.flatMap((m) => (m.active && m.email ? [{ userId: m.userId, label: m.name ?? m.email, role: m.role }] : []));

  return (
    <main className={styles.page}>
      <Link href={`/firms/${firmId}/jobs/new`} className={styles.back}>
        ← New job
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{firm.firmName}</p>
        <h1 className={styles.title}>Quick job</h1>
      </header>
      <QuickJobForm firmId={firmId} people={people} />
    </main>
  );
}
