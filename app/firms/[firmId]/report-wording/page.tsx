import Link from "next/link";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { getFirmWording } from "@/lib/db/final-reports";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { wordingBoxes } from "@/lib/reports/firm-wording";
import { WordingForm } from "./wording-form";

/** The firm's standard report paragraphs and state sentences (admins). */
export default async function ReportWordingPage({ params }: PageProps<"/firms/[firmId]/report-wording">) {
  const { firmId } = await params;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin"]);
  const { wording, raw, updatedAt } = await getFirmWording(firmId);
  // A stored value that no longer passes the checks is shown as typed, to fix.
  const boxes = wording ? wordingBoxes(wording) : raw && typeof raw === "object" ? safeBoxes(raw) : {};

  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>
        ← Your firms
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{firm.firmName}</p>
        <h1 className={styles.title}>Report wording</h1>
      </header>
      {!wording && <Flag kind="review">Final reports can&apos;t be made until this is filled in. Copy each paragraph from one of the firm&apos;s own reports.</Flag>}
      {updatedAt && (
        <p className={styles.muted}>
          Last saved <LocalTime iso={updatedAt} withDate />.
        </p>
      )}
      <WordingForm firmId={firmId} boxes={boxes} />
    </main>
  );
}

function safeBoxes(raw: object): Record<string, string> {
  try {
    return wordingBoxes(raw as Parameters<typeof wordingBoxes>[0]);
  } catch {
    return {};
  }
}
