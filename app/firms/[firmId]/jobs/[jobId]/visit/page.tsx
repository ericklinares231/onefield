import Link from "next/link";
import { notFound } from "next/navigation";
import { BottomBar, FieldPage } from "@/components/field-page";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import { progressText } from "@/lib/checks/setup-steps";
import { listAssignments } from "@/lib/db/job-people";
import { getJob, takesFieldWork } from "@/lib/db/jobs";
import { requireFirmRole } from "@/lib/db/memberships";
import { listVisitMorningSetup } from "@/lib/db/morning-setup";
import { requireUser } from "@/lib/db/session";
import { myFullName } from "@/lib/db/signoffs";
import { isRunning } from "@/lib/checks/samples";
import { stoppedText } from "@/lib/checks/work-status";
import { listClearanceAreas, listVisitCounts, listVisitSamples } from "@/lib/db/samples";
import { listJobActivities, listJobMinimumChanges, listMinimumVersions } from "@/lib/db/minimums";
import { listJobWorkers } from "@/lib/db/workers";
import { shortfalls, visitMinimums } from "@/lib/checks/visit-minimums";
import { WorkAreaMinimums } from "@/components/work-area-minimums";
import { listVisitScopes } from "@/lib/db/visit-scope";
import { getMyOpenVisit, listVisitLog } from "@/lib/db/visits";
import { CheckInArea } from "./check-in-area";
import { OutboxProvider } from "@/components/outbox-provider";
import { KeepOnPhone } from "@/components/keep-on-phone";
import { NoSignalBanner } from "@/components/no-signal-banner";
import { WaitingPanel } from "@/components/waiting-panel";
import { WaitingSamples } from "@/components/waiting-samples";
import { CheckOutForm } from "./checkout-form";
import { NoteForm } from "./note-form";
import { VisitQuickActions } from "@/components/visit-quick-actions";
import { SamplesSection } from "@/components/samples-section";
import { PhotosSection } from "@/components/photos-section";
import { listVisitPhotos } from "@/lib/db/photos";

/** The tech's screen for today's visit: what's done and what's left, the log, check out. */
export default async function VisitPage({ params }: PageProps<"/firms/[firmId]/jobs/[jobId]/visit">) {
  const { firmId, jobId } = await params;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const job = await getJob(firmId, jobId);
  if (!job) notFound();

  const [open, assigned, myName] = await Promise.all([getMyOpenVisit(user.id), listAssignments(firmId, jobId), myFullName(user.id)]);
  const isAssigned = assigned.some((a) => a.userId === user.id);
  const hereVisit = open && open.jobId === jobId ? open : null;
  const [lines, setups, scopes, samples, counts, sizes, versions, activities, changes, workers, photos] = hereVisit
    ? await Promise.all([
        listVisitLog(firmId, hereVisit.id),
        listVisitMorningSetup(firmId, hereVisit.id),
        listVisitScopes(firmId, hereVisit.id),
        listVisitSamples(firmId, hereVisit.id),
        listVisitCounts(firmId, hereVisit.id),
        listClearanceAreas(firmId, hereVisit.id),
        listMinimumVersions(firmId),
        listJobActivities(firmId, jobId),
        listJobMinimumChanges(firmId, jobId),
        listJobWorkers(firmId, jobId),
        listVisitPhotos(firmId, hereVisit.id),
      ])
    : [[], [], [], [], new Map(), new Map<string, number>(), [], [], [], [], []];
  const minimums = hereVisit
    ? visitMinimums({ visit: { ...hereVisit, checkedOutAt: null }, workAreas: setups.map((s) => s.briefing.workArea), activities, samples, versions, sizes, changes, workers })
    : { areas: [], noMinimums: false, workerLines: [] };
  const needs = new Map(minimums.areas.map((a) => [a.workArea, a.clearanceNeed]));

  const setupHref = `/firms/${firmId}/jobs/${jobId}/visit/setup`;
  const areas = setups.map((s) => {
    const scope = scopes.find((x) => x.briefingId === s.briefing.id) ?? null;
    const progress = { briefing: true, scope: scope !== null, inspection: s.inspection !== null };
    return {
      workArea: s.briefing.workArea,
      done: progress.inspection,
      text: progressText(progress, s.work),
      notAuthorized: s.work !== null && !s.work.authorized,
      stopped: s.work && !s.work.authorized && s.work.stop !== "other" ? stoppedText(s.briefing.workArea, s.work) : null,
    };
  });
  const unfinished = areas.find((a) => !a.done);
  const canCheckIn = !hereVisit && !open && isAssigned && takesFieldWork(job.status);

  // Live taps can wait on the phone with no signal here (offline step A).
  return (
    <OutboxProvider userId={user.id}>
    <FieldPage back={{ href: `/firms/${firmId}/jobs/${jobId}`, label: "Job" }} eyebrow={job.clientName} title={job.address}>
      {!hereVisit && open && (
        <Flag kind="review">
          You&apos;re still checked in at {open.jobAddress} (since <LocalTime iso={open.checkedInAt} withDate />).{" "}
          <Link href={`/firms/${open.firmId}/jobs/${open.jobId}/visit`}>Go there to check out</Link> before checking in here.
        </Flag>
      )}
      {!hereVisit && !open && !isAssigned && <Flag kind="info">You&apos;re not assigned to this job, so you can&apos;t check in here.</Flag>}
      {!hereVisit && !open && isAssigned && !takesFieldWork(job.status) && (
        <Flag kind="info">This job is marked {job.status === "cancelled" ? "cancelled" : "complete"}, so it doesn&apos;t take new visits.</Flag>
      )}
      {canCheckIn && !myName && (
        <>
          <Flag kind="fix">Before your first check-in: add your full name. It prints on the daily log as the Industrial Hygienist.</Flag>
          <BottomBar>
            <Link href={`/your-name?next=${encodeURIComponent(`/firms/${firmId}/jobs/${jobId}/visit`)}`} className={`${styles.primary} ${f.buttonLink}`}>
              Add my name
            </Link>
          </BottomBar>
        </>
      )}
      {canCheckIn && myName && <CheckInArea firmId={firmId} jobId={jobId} />}

      <NoSignalBanner />
      {hereVisit && (
        <>
          <KeepOnPhone visitId={hereVisit.id} />
          <section className={`${styles.card} ${styles.stack}`}>
            <h2 className={styles.h2}>Today</h2>
            <p style={{ margin: 0 }}>
              Checked in at <strong><LocalTime iso={hereVisit.checkedInAt} /></strong>
            </p>
            {areas.length === 0 ? (
              <Flag kind="info">Morning setup not started.</Flag>
            ) : (
              areas.map((a) => (
                <Link key={a.workArea} href={`${setupHref}?area=${encodeURIComponent(a.workArea)}`} className={f.rowLink}>
                  <span className={f.toggleText}>
                    <strong>{a.workArea}</strong>
                    <span className={f.toggleHint}>{a.text}</span>
                  </span>
                  <span aria-hidden="true">›</span>
                </Link>
              ))
            )}
            {areas.flatMap((a) => (a.stopped ? [a] : [])).map((a) => (
              <div key={a.workArea} className={styles.stack}>
                <Flag kind="review" role="alert">
                  <strong>{a.stopped}</strong> No work until a re-check passes.
                </Flag>
                <Link href={`${setupHref}?area=${encodeURIComponent(a.workArea)}&step=recheck`} className={styles.linkButton}>
                  Fix and check again · {a.workArea}
                </Link>
              </div>
            ))}
            {areas.some((a) => a.notAuthorized && !a.stopped) && <Flag kind="review">Work isn&apos;t authorized yet in one work area.</Flag>}
            <p className={styles.muted}>
              Log: {lines.length === 0 ? "nothing yet" : `${lines.length} ${lines.length === 1 ? "entry" : "entries"}`}
            </p>
            {areas.length > 0 && !unfinished && (
              <Link href={setupHref} className={`${styles.secondary} ${f.buttonLink}`}>
                Set up another work area
              </Link>
            )}
          </section>

          <WaitingPanel />
          <SamplesSection firmId={firmId} visitId={hereVisit.id} newHref={`/firms/${firmId}/jobs/${jobId}/visit/samples/new`} samples={samples} stop="live" counts={counts} needs={needs} workers={workers} canCount />
          <WaitingSamples firmId={firmId} visitId={hereVisit.id} />
          <WorkAreaMinimums areas={minimums.areas} workerLines={minimums.workerLines} noMinimums={minimums.noMinimums} firmId={firmId} visitId={hereVisit.id} editable />
          <PhotosSection photos={photos} editable={{ firmId, visitId: hereVisit.id, userId: user.id, newHref: `/firms/${firmId}/jobs/${jobId}/visit/photos/new` }} />

          {lines.length > 0 && (
            <section className={`${styles.card} ${styles.stack}`}>
              <h2 className={styles.h2}>Today&apos;s log</h2>
              <ul className={styles.list}>
                {lines.map((l) => (
                  <li key={l.id} className={styles.row} style={{ alignItems: "flex-start" }}>
                    <strong style={{ minWidth: 80 }}>
                      <LocalTime iso={l.at} />
                    </strong>
                    <div className={styles.who}>
                      <span style={{ whiteSpace: "pre-wrap" }}>{l.body}</span>
                      {l.spoken && <span className={styles.muted}>Spoken</span>}
                      {l.enteredLater && <span className={styles.muted}>Entered later: {l.laterReason}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <NoteForm firmId={firmId} visitId={hereVisit.id} quiet={areas.length === 0 || !!unfinished} />
          <CheckOutForm
            firmId={firmId}
            jobId={jobId}
            visitId={hereVisit.id}
            running={samples.filter(isRunning).length}
            shortfalls={shortfalls(minimums.areas, minimums.workerLines)}
          />

          <BottomBar>
            {(areas.length === 0 || unfinished) && (
              <Link
                href={unfinished ? `${setupHref}?area=${encodeURIComponent(unfinished.workArea)}` : setupHref}
                className={styles.linkButton}
              >
                {areas.length === 0 ? "Start morning setup" : `Continue morning setup · ${unfinished?.workArea}`}
              </Link>
            )}
            <VisitQuickActions photoHref={`/firms/${firmId}/jobs/${jobId}/visit/photos/new`} sampleHref={`/firms/${firmId}/jobs/${jobId}/visit/samples/new`} />
          </BottomBar>
        </>
      )}
    </FieldPage>
    </OutboxProvider>
  );
}
