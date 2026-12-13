import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BriefingSummary } from "@/components/briefing-summary";
import { FieldPage } from "@/components/field-page";
import { InspectionSummary, RecheckSummary } from "@/components/inspection-summary";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import { ScopeSummary } from "@/components/scope-summary";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import type { ListRow } from "@/lib/checks/scope";
import { getJob } from "@/lib/db/jobs";
import { listMaterials } from "@/lib/db/materials";
import { listClearanceAreas, listVisitCounts, listVisitSamples } from "@/lib/db/samples";
import { listJobActivities, listJobMinimumChanges, listMinimumVersions } from "@/lib/db/minimums";
import { listJobWorkers } from "@/lib/db/workers";
import { visitMinimums } from "@/lib/checks/visit-minimums";
import { WorkAreaMinimums } from "@/components/work-area-minimums";
import { requireFirmRole } from "@/lib/db/memberships";
import { listVisitMorningSetup } from "@/lib/db/morning-setup";
import { requireUser } from "@/lib/db/session";
import { getVisitDetails } from "@/lib/db/visit-details";
import { listVisitScopes } from "@/lib/db/visit-scope";
import { getVisit, listVisitLog } from "@/lib/db/visits";
import { SamplesSection } from "@/components/samples-section";
import { PhotosSection } from "@/components/photos-section";
import { listVisitPhotos } from "@/lib/db/photos";
import { loadDailyLog } from "@/lib/db/daily-log";
import { readSignatureImage } from "@/lib/db/signoff-secret";
import { contentHash, listSignoffs, myFullName, mySignature } from "@/lib/db/signoffs";
import { signBlockers, signStatus } from "@/lib/reports/signoff";
import { SignPanel } from "./sign-panel";
import { listShares } from "@/lib/db/report-shares";
import { DayHeader } from "./day-header";
import { RevealWorkers } from "./reveal-workers";

const MESSAGES: Record<string, string> = {
  "day-closed": "Day closed. This is the daily report preview: check it over.",
  "details-edited": "Visit details updated. The change is listed below for the reviewer.",
};

/**
 * One visit, read-only (office sees any; a tech sees their own): the daily
 * report preview. Visit details on top, then the Time | Activity table.
 */
export default async function VisitLogPage({ params, searchParams }: PageProps<"/firms/[firmId]/jobs/[jobId]/visits/[visitId]">) {
  const { firmId, jobId, visitId } = await params;
  const { msg } = await searchParams;
  const user = await requireUser();
  const me = await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const [job, visit] = await Promise.all([getJob(firmId, jobId), getVisit(firmId, jobId, visitId)]);
  if (!job || !visit) notFound();
  const [lines, setups, scopes, materials, versions, samples, counts, sizes, minimumVersions, activities, changes, workers, photos] = await Promise.all([
    listVisitLog(firmId, visitId),
    listVisitMorningSetup(firmId, visitId),
    listVisitScopes(firmId, visitId),
    listMaterials(firmId, jobId),
    getVisitDetails(firmId, visitId),
    listVisitSamples(firmId, visitId),
    listVisitCounts(firmId, visitId),
    listClearanceAreas(firmId, visitId),
    listMinimumVersions(firmId),
    listJobActivities(firmId, jobId),
    listJobMinimumChanges(firmId, jobId),
    listJobWorkers(firmId, jobId),
    listVisitPhotos(firmId, visitId),
  ]);
  const minimums = visitMinimums({
    visit,
    workAreas: setups.map((s) => s.briefing.workArea),
    activities,
    samples,
    versions: minimumVersions,
    sizes,
    changes,
    workers,
  });
  const own = visit.userId === user.id && visit.checkedOutAt !== null;
  // The Daily Log and Data Sheet (after check-out and visit details): the download, or what to fix first.
  const daily = visit.checkedOutAt && versions.length > 0 ? await loadDailyLog(firmId, jobId, visitId) : null;
  // Review and sign (reviewers and admins), once the log can be made.
  const office = me.role === "admin" || me.role === "reviewer";
  const signing =
    office && daily?.ok
      ? await (async () => {
          const content = { log: daily.log, sheet: daily.sheet };
          const hash = contentHash(content);
          const [signoffs, name, sig] = await Promise.all([listSignoffs(firmId, visitId), myFullName(user.id), mySignature(user.id)]);
          const blockers = signBlockers(content);
          const status = signStatus(signoffs[0] ?? null, hash);
          // The signature preview only when Sign will be offered; a missing image means "set it up again".
          let preview: string | null = null;
          if (sig && status.kind !== "signed" && blockers.length === 0) {
            try {
              preview = `data:image/png;base64,${Buffer.from(await readSignatureImage(sig.imagePath)).toString("base64")}`;
            } catch (e) {
              console.error(`Signature preview unavailable: ${String(e)}`);
            }
          }
          const sent = await listShares(firmId, signoffs.map((x) => x.id));
          return { hash, blockers, status, name, preview, signoffs, sent };
        })()
      : null;
  const logHref = `/firms/${firmId}/jobs/${jobId}/visits/${visitId}/daily-log`;
  const message = typeof msg === "string" ? MESSAGES[msg] : undefined;
  const rowsForCheck: ListRow[] = materials;
  const areaOf = (briefingId: string) => setups.find((s) => s.briefing.id === briefingId)?.briefing.workArea ?? "";

  // Log lines, briefings and inspections, each at its own time.
  const rows: { key: string; at: string; content: ReactNode }[] = [
    ...lines.map((l) => ({
      key: l.id,
      at: l.at,
      content: (
        <>
          <span style={{ whiteSpace: "pre-wrap" }}>{l.body}</span>
          {l.enteredLater && (
            <div style={{ marginTop: 4 }}>
              <Flag kind="review">
                Entered later (saved <LocalTime iso={l.savedAt} />): {l.laterReason}
              </Flag>
            </div>
          )}
        </>
      ),
    })),
    ...setups.flatMap(({ briefing, previous, inspection }) => [
      { key: briefing.id, at: briefing.at, content: <BriefingSummary briefing={briefing} previous={previous} /> },
      ...(inspection
        ? [
            { key: inspection.id, at: inspection.at, content: <InspectionSummary inspection={inspection} briefing={briefing} rechecks="apart" /> },
            // Each "Fix and check again" at its own time.
            ...inspection.rechecks.map((r) => ({ key: r.id, at: r.at, content: <RecheckSummary recheck={r} workArea={briefing.workArea} /> })),
          ]
        : []),
    ]),
    // Today's scope: the items saved together at each time (more can be added later in the day).
    ...scopes.flatMap((scope) => {
      const area = areaOf(scope.briefingId);
      const times = [...new Set([scope.at, ...scope.items.map((i) => i.at)])];
      return times.map((at) => {
        const items = scope.items.filter((i) => i.at === at);
        const first = at === scope.at;
        return {
          key: `${scope.id}-${at}`,
          at,
          content: (
            <div className={styles.stack}>
              <strong>
                {first ? "Today's scope" : "Added to today's scope"} · {area}
              </strong>
              <ScopeSummary scope={{ ...scope, noRemoval: first && scope.noRemoval, items }} rows={rowsForCheck} workArea={area} />
            </div>
          ),
        };
      });
    }),
    ...scopes.flatMap((scope) =>
      scope.changes.map((c) => ({
        key: c.id,
        at: c.at,
        content: (
          <div className={styles.stack}>
            <strong>Scope change · {areaOf(scope.briefingId)}</strong>
            <span>
              {c.material} ({c.location}): approved by {c.approvedBy}, {c.basis}.{c.basisNote ? ` ${c.basisNote}` : ""}
            </span>
            {c.enteredLater && (
              <Flag kind="review">
                Entered later (saved <LocalTime iso={c.savedAt} />): {c.laterReason}
              </Flag>
            )}
          </div>
        ),
      })),
    ),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  return (
    <FieldPage
      back={{ href: `/firms/${firmId}/jobs/${jobId}`, label: "Job" }}
      eyebrow={`${job.address} · ${visit.who}`}
      title={
        <>
          Visit on <LocalTime iso={visit.checkedInAt} withDate />
        </>
      }
    >
      {message && <Flag kind="ok">{message}</Flag>}
      <DayHeader
        visit={visit}
        jobAddress={job.address}
        versions={versions}
        editHref={own ? `/firms/${firmId}/jobs/${jobId}/visits/${visitId}/details` : null}
      />
      {daily && (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2 className={styles.h2}>Daily log and data sheet</h2>
          <p className={styles.muted} style={{ margin: 0 }}>
            One Word file (or PDF) in the firm&apos;s layout, from what was recorded below: the daily log, then the PCM data sheet. A draft until a reviewer signs it. Lunch, hours, mileage and expenses stay in the app.
          </p>
          {daily.ok ? (
            <>
              <a href={`/firms/${firmId}/jobs/${jobId}/visits/${visitId}/daily-log`} className={`${styles.primary} ${f.buttonLink}`} download>
                Download daily log and data sheet (Word)
              </a>
              <a href={`/firms/${firmId}/jobs/${jobId}/visits/${visitId}/daily-log?format=pdf`} className={`${styles.secondary} ${f.buttonLink}`} download>
                Download as PDF
              </a>
            </>
          ) : (
            <Flag kind="review">
              <span style={{ whiteSpace: "pre-wrap" }}>{daily.problem}</span>
            </Flag>
          )}
        </section>
      )}
      {signing && (
        <SignPanel
          firmId={firmId}
          jobId={jobId}
          visitId={visitId}
          status={signing.status}
          blockers={signing.blockers}
          hash={signing.hash}
          signer={{ name: signing.name, signature: signing.preview }}
          signatureHref={`/signature?back=${encodeURIComponent(`/firms/${firmId}/jobs/${jobId}/visits/${visitId}`)}`}
          signedCopies={signing.signoffs.map((x) => ({ id: x.id, signedAt: x.signedAt, by: x.signerName, href: `${logHref}?signoff=${x.id}`, pdfHref: `${logHref}?signoff=${x.id}&format=pdf` }))}
          send={
            signing.status.kind === "signed"
              ? {
                  signoffId: signing.signoffs[0].id,
                  pdfHref: `${logHref}?signoff=${signing.signoffs[0].id}&format=pdf`,
                  subject: `Signed daily log, ${signing.signoffs[0].content.log.header.find(([label]) => label === "Date")?.[1] ?? signing.signoffs[0].signedAt.slice(0, 10)}`,
                }
              : null
          }
          sent={signing.sent.map((x) => ({ id: x.id, at: x.sharedAt, by: x.by, how: x.method }))}
        />
      )}
      <section className={styles.card}>
        <h2 className={styles.h2}>Summary of activities</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Time</th>
              <th>Activity / observation</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><LocalTime iso={visit.checkedInAt} /></td>
              <td>Checked in on site.</td>
            </tr>
            {rows.map((r) => (
              <tr key={r.key}>
                <td><LocalTime iso={r.at} /></td>
                <td>{r.content}</td>
              </tr>
            ))}
            {visit.checkedOutAt && (
              <tr>
                <td><LocalTime iso={visit.checkedOutAt} /></td>
                <td>
                  Checked out.
                  {visit.checkoutEnteredLater && (
                    <div style={{ marginTop: 4 }}>
                      <Flag kind="review">Check-out time entered later: {visit.checkoutReason}</Flag>
                    </div>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      {(me.role === "admin" || me.role === "reviewer") && samples.some((s) => s.workerId) && (
        <RevealWorkers firmId={firmId} jobId={jobId} visitId={visitId} />
      )}
      <WorkAreaMinimums areas={minimums.areas} workerLines={minimums.workerLines} noMinimums={minimums.noMinimums} firmId={firmId} visitId={visitId} editable={false} />
      {samples.length > 0 && (
        <SamplesSection
          firmId={firmId}
          visitId={visitId}
          newHref={null}
          samples={samples}
          stop={own ? "later" : null}
          counts={counts}
          workers={workers}
          needs={new Map(minimums.areas.map((a) => [a.workArea, a.clearanceNeed]))}
          // The tech who took the samples, or the firm's reviewer or admin, enters fiber counts.
          canCount={visit.userId === user.id || me.role === "admin" || me.role === "reviewer"}
        />
      )}
      <PhotosSection photos={photos} />
    </FieldPage>
  );
}
