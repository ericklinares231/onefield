import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BriefingSummary } from "@/components/briefing-summary";
import { InspectionSummary } from "@/components/inspection-summary";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";
import { ScopeSummary } from "@/components/scope-summary";
import styles from "@/components/ui.module.css";
import type { ListRow } from "@/lib/checks/scope";
import { getJob } from "@/lib/db/jobs";
import { listMaterials } from "@/lib/db/materials";
import { requireFirmRole } from "@/lib/db/memberships";
import { listVisitMorningSetup } from "@/lib/db/morning-setup";
import { requireUser } from "@/lib/db/session";
import { listVisitScopes } from "@/lib/db/visit-scope";
import { getVisit, listVisitLog } from "@/lib/db/visits";

/** One visit's log, read-only (office sees any; a tech sees their own). */
export default async function VisitLogPage({ params }: PageProps<"/firms/[firmId]/jobs/[jobId]/visits/[visitId]">) {
  const { firmId, jobId, visitId } = await params;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const [job, visit] = await Promise.all([getJob(firmId, jobId), getVisit(firmId, jobId, visitId)]);
  if (!job || !visit) notFound();
  const [lines, setups, scopes, materials] = await Promise.all([
    listVisitLog(firmId, visitId),
    listVisitMorningSetup(firmId, visitId),
    listVisitScopes(firmId, visitId),
    listMaterials(firmId, jobId),
  ]);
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
            <div className={styles.flagWarn} style={{ marginTop: 4 }}>
              Entered later (saved <LocalTime iso={l.savedAt} />): {l.laterReason}
            </div>
          )}
        </>
      ),
    })),
    ...setups.flatMap(({ briefing, previous, inspection }) => [
      { key: briefing.id, at: briefing.at, content: <BriefingSummary briefing={briefing} previous={previous} /> },
      ...(inspection
        ? [{ key: inspection.id, at: inspection.at, content: <InspectionSummary inspection={inspection} briefing={briefing} /> }]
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
    <main className={styles.page}>
      <Link href={`/firms/${firmId}/jobs/${jobId}`} className={styles.back}>
        ← Job
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{job.address}</p>
        <h1 className={styles.title}>
          Visit on <LocalTime iso={visit.checkedInAt} withDate />
        </h1>
        <p className={styles.muted}>{visit.who}</p>
      </header>
      <section className={styles.card}>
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
                    <div className={styles.flagWarn} style={{ marginTop: 4 }}>
                      Check-out time entered later: {visit.checkoutReason}
                    </div>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
