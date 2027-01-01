"use client";
// Today's visit: where each work area's morning setup stands, and the button to go on
// with it. Counts what this phone hasn't sent yet too (offline step B2), marked as such.
import Link from "next/link";
import f from "@/components/field.module.css";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";
import type { SetupData } from "@/lib/checks/setup-records";
import { progressText } from "@/lib/checks/setup-steps";
import { stoppedText } from "@/lib/checks/work-status";
import type { BriefingRecord } from "@/lib/db/morning-setup";
import { useSetupData } from "@/lib/db/use-setup-data";

type Props = { data: SetupData; visit: { id: string; jobId: string }; setupHref: string };
const NO_BRIEFINGS: BriefingRecord[] = []; // only needed to show what changed since an earlier day

function useAreas({ data, visit }: Props) {
  const { setups, scopes, waiting } = useSetupData(data, visit, NO_BRIEFINGS);
  return setups.map((s) => {
    const scope = scopes.find((x) => x.briefingId === s.briefing.id) ?? null;
    const ids = [s.briefing.id, scope?.id, s.inspection?.id, ...(s.inspection?.rechecks.map((r) => r.id) ?? [])];
    return {
      workArea: s.briefing.workArea,
      done: s.inspection !== null,
      text: progressText({ briefing: true, scope: scope !== null, inspection: s.inspection !== null }, s.work),
      notSent: ids.some((id) => id !== undefined && waiting.has(id)),
      notAuthorized: s.work !== null && !s.work.authorized,
      stopped: s.work && !s.work.authorized && s.work.stop !== "other" ? stoppedText(s.briefing.workArea, s.work) : null,
    };
  });
}

export function SetupToday(props: Props) {
  const areas = useAreas(props);
  const href = (workArea: string) => `${props.setupHref}?area=${encodeURIComponent(workArea)}`;
  return (
    <>
      {areas.length === 0 ? (
        <Flag kind="info">Morning setup not started.</Flag>
      ) : (
        areas.map((a) => (
          <Link key={a.workArea} href={href(a.workArea)} className={f.rowLink}>
            <span className={f.toggleText}>
              <strong>{a.workArea}</strong>
              <span className={f.toggleHint}>
                {a.text}
                {a.notSent ? " · on this phone, not sent yet" : ""}
              </span>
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
          <Link href={`${href(a.workArea)}&step=recheck`} className={styles.linkButton}>
            Fix and check again · {a.workArea}
          </Link>
        </div>
      ))}
      {areas.some((a) => a.notAuthorized && !a.stopped) && <Flag kind="review">Work isn&apos;t authorized yet in one work area.</Flag>}
      {areas.length > 0 && areas.every((a) => a.done) && (
        <Link href={props.setupHref} className={`${styles.secondary} ${f.buttonLink}`}>
          Set up another work area
        </Link>
      )}
    </>
  );
}

/** The main button while setup isn't finished. */
export function ContinueSetup(props: Props) {
  const areas = useAreas(props);
  const unfinished = areas.find((a) => !a.done);
  if (areas.length > 0 && !unfinished) return null;
  return (
    <Link href={unfinished ? `${props.setupHref}?area=${encodeURIComponent(unfinished.workArea)}` : props.setupHref} className={styles.linkButton}>
      {unfinished ? `Continue morning setup · ${unfinished.workArea}` : "Start morning setup"}
    </Link>
  );
}
