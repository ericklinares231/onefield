import Link from "next/link";
import { notFound } from "next/navigation";
import { BriefingSummary } from "@/components/briefing-summary";
import { InspectionSummary } from "@/components/inspection-summary";
import styles from "@/components/ui.module.css";
import { getJob } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { latestBriefingFor, listJobBriefings, listVisitMorningSetup, sameWorkArea, workAreaChoices } from "@/lib/db/morning-setup";
import { requireUser } from "@/lib/db/session";
import { getMyOpenVisit } from "@/lib/db/visits";
import { BriefingForm } from "./briefing-form";
import { InspectionForm } from "./inspection-form";
import { WorkAreaPicker } from "./work-area-picker";

/** Morning setup for today's visit: supervisor briefing and pre-work inspection, per work area. */
export default async function MorningSetupPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/[jobId]/visit/setup">) {
  const { firmId, jobId } = await params;
  const { area } = await searchParams;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const job = await getJob(firmId, jobId);
  if (!job) notFound();

  const visitHref = `/firms/${firmId}/jobs/${jobId}/visit`;
  const open = await getMyOpenVisit(user.id);
  if (!open || open.jobId !== jobId) {
    return (
      <main className={styles.page}>
        <Link href={visitHref} className={styles.back}>
          ← Today&apos;s visit
        </Link>
        <p className={styles.warn}>Check in at this job first. Morning setup belongs to today&apos;s visit.</p>
      </main>
    );
  }

  const [setups, jobBriefings] = await Promise.all([listVisitMorningSetup(firmId, open.id), listJobBriefings(firmId, jobId)]);
  const choices = await workAreaChoices(firmId, jobId, jobBriefings);
  const workArea = typeof area === "string" ? area.trim().slice(0, 120) : "";
  const startingArea = workArea && !setups.some((s) => sameWorkArea(s.briefing.workArea, workArea)) ? workArea : "";
  const previous = startingArea ? latestBriefingFor(jobBriefings, startingArea, open.id) : null;

  return (
    <main className={styles.page}>
      <Link href={visitHref} className={styles.back}>
        ← Today&apos;s visit
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{job.address}</p>
        <h1 className={styles.title}>Morning setup</h1>
      </header>

      {setups.map(({ briefing, previous: from, inspection }) => (
        <div key={briefing.id} className={styles.stack}>
          <section className={styles.card}>
            <BriefingSummary briefing={briefing} previous={from} />
          </section>
          {inspection ? (
            <section className={styles.card}>
              <InspectionSummary inspection={inspection} briefing={briefing} />
            </section>
          ) : (
            <InspectionForm firmId={firmId} visitId={open.id} briefingId={briefing.id} workArea={briefing.workArea} briefing={briefing.answers} />
          )}
        </div>
      ))}

      {startingArea ? (
        <>
          <BriefingForm
            key={startingArea}
            firmId={firmId}
            visitId={open.id}
            workArea={startingArea}
            previous={
previous ? { id: previous.id, at: previous.at, answers: previous.answers } : null
            }
          />
          <Link href="?" className={styles.back}>
            Pick a different work area
          </Link>
        </>
      ) : (
        <WorkAreaPicker choices={choices} done={setups.map((s) => s.briefing.workArea)} />
      )}
    </main>
  );
}
