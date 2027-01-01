// The end of morning setup for one work area: what was done, any flags for
// the reviewer, and what's next (never a bare "Saved").
import Link from "next/link";
import { BriefingSummary } from "@/components/briefing-summary";
import { BottomBar } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { InspectionSummary } from "@/components/inspection-summary";
import { LocalTime } from "@/components/local-time";
import { ScopeSummary } from "@/components/scope-summary";
import { SetupLink } from "@/components/setup-link";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import { briefingFlags } from "@/lib/checks/briefing";
import { checkPressure } from "@/lib/checks/pressure";
import { stoppedText } from "@/lib/checks/work-status";
import { type ListRow, scopeFlag, scopeStatus } from "@/lib/checks/scope";
import type { MorningSetup } from "@/lib/db/morning-setup";
import type { ScopeRecord } from "@/lib/db/visit-scope";


/** How many things in this work area's setup the reviewer will see flagged. */
function countFlags(setup: MorningSetup, scope: ScopeRecord | null, rows: ListRow[]): number {
  const { briefing, inspection } = setup;
  let n = briefingFlags(briefing.answers).length + (briefing.enteredLater ? 1 : 0);
  if (inspection) {
    n += inspection.items.filter((i) => i.result === "problem").length;
    if (briefing.answers.containment !== "none" && checkPressure(inspection.manometer).status !== "pass") n += 1;
    if (!inspection.workAuthorized) n += 1;
    n += inspection.rechecks.filter((r) => !r.workAuthorized).length;
    if (inspection.enteredLater) n += 1;
  }
  for (const item of scope?.items ?? []) {
    const status = scopeStatus(
      item.materialId
        ? { materialId: item.materialId, typedMaterial: null, typedLocation: null }
        : { materialId: null, typedMaterial: item.typedMaterial ?? "", typedLocation: item.typedLocation ?? "" },
      rows,
      briefing.workArea,
    );
    const change = scope?.changes.find((c) => c.scopeItemId === item.id) ?? null;
    if (scopeFlag(status, briefing.workArea, change)?.level === "review") n += 1;
    if (item.enteredLater) n += 1;
  }
  return n;
}

export function AreaDone(props: { setup: MorningSetup; scope: ScopeRecord | null; rows: ListRow[]; areaHref: string; visitHref: string; /** Ids of what's still on this phone. */ notSent: Set<string>; /** Part of it is still on this phone; `authorized`: the work authorization too. */ waiting: { any: boolean; authorized: boolean } }) {
  const { setup, scope, rows, areaHref } = props;
  const { briefing, inspection, previous, work } = setup;
  const flags = countFlags(setup, scope, rows);
  return (
    <>
      {work?.authorized && props.waiting.authorized ? (
        <Flag kind="waiting" role="status">
          <strong>{briefing.workArea}: work authorized on this phone at <LocalTime iso={work.at} />, not sent yet.</strong> It&apos;s sent by itself when
          signal comes back. If OneField turns it down you&apos;ll see it here: stop work then.
        </Flag>
      ) : work?.authorized ? (
        <Flag kind="ok">
          <strong>{briefing.workArea} is set up.</strong> Work authorized at <LocalTime iso={work.at} />.
        </Flag>
      ) : (
        work && (
          <Flag kind="review" role="alert">
            <strong>{stoppedText(briefing.workArea, work)}</strong>{" "}
            {work.stop === "other" && (inspection?.rechecks.at(-1)?.cause ?? inspection?.notAuthorizedReason)}{" "}
            No work until it&apos;s fixed and checked again.
          </Flag>
        )
      )}
      {work && !work.authorized && (
        <SetupLink href={`${areaHref}&step=recheck`} className={`${styles.primary} ${f.buttonLink}`}>
          Fix and check again
        </SetupLink>
      )}
      {props.waiting.any && !props.waiting.authorized && (
        <Flag kind="waiting" role="status">
          Kept on this phone, not saved yet. It&apos;s sent by itself when signal comes back.
        </Flag>
      )}
      {flags > 0 ? (
        <Flag kind="review">
          {flags} {flags === 1 ? "flag" : "flags"} for the reviewer (below).
        </Flag>
      ) : (
        <Flag kind="ok">Nothing flagged.</Flag>
      )}

      <section className={styles.card}>
        <BriefingSummary briefing={briefing} previous={previous} />
      </section>
      <section className={`${styles.card} ${styles.stack}`}>
        <strong>Today&apos;s scope · {briefing.workArea}</strong>
        {scope ? (
          <ScopeSummary notSent={props.notSent} scope={scope} rows={rows} workArea={briefing.workArea} changeHref={(id) => `${areaHref}&change=${id}`} />
        ) : (
          <Flag kind="info">Not entered. You can add it now or later today.</Flag>
        )}
      </section>
      {inspection && (
        <section className={styles.card}>
          <InspectionSummary inspection={inspection} briefing={briefing} authorizationNotSent={props.waiting.authorized} />
        </section>
      )}

      <SetupLink href={`${areaHref}&step=scope`} className={`${styles.secondary} ${f.buttonLink}`}>
        {scope ? "Add to today's scope" : "Enter today's scope"}
      </SetupLink>
      <SetupLink href="?" className={`${styles.secondary} ${f.buttonLink}`}>
        Set up another work area
      </SetupLink>
      <BottomBar>
        <Link href={props.visitHref} className={styles.linkButton}>
          Back to today&apos;s visit
        </Link>
      </BottomBar>
    </>
  );
}
