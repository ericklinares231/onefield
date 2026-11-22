import Link from "next/link";
import styles from "@/components/ui.module.css";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { UploadForm } from "./upload-form";

// Scanning a long report can take a while; allow up to 5 minutes.
export const maxDuration = 300;

export default async function NewJobFromDocumentPage({
  params,
}: PageProps<"/firms/[firmId]/jobs/new/document">) {
  const { firmId } = await params;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);

  return (
    <main className={styles.page}>
      <Link href={`/firms/${firmId}/jobs/new`} className={styles.back}>
        ← New job
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{firm.firmName}</p>
        <h1 className={styles.title}>Start from a document</h1>
      </header>
      <p className={styles.muted}>
        OneField reads the PDF and fills in the job details and the material list. Nothing is saved as a job until
        you&apos;ve checked it and tapped Create job. Every material row still needs a reviewer&apos;s confirmation.
      </p>
      <UploadForm firmId={firmId} />
    </main>
  );
}
