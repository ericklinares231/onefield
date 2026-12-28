// Whether a job's final report is waiting for a reviewer's signature, for the
// Dashboard: never signed, or changed since its newest signed copy (the copy's hash
// no longer matches the report as it is now), and the first thing stopping it.

export type FinalSignState = { changed: boolean; problem: string | null };

/** null: signed as it is now. latestHash: the newest signed copy's hash, or null when never signed. */
export function finalSignState(latestHash: string | null, currentHash: string, blockers: string[]): FinalSignState | null {
  if (latestHash !== null && latestHash === currentHash) return null;
  const more = blockers.length > 1 ? ` (+${blockers.length - 1} more)` : "";
  return { changed: latestHash !== null, problem: blockers.length ? blockers[0].replace(/\.$/, "") + more : null };
}

/**
 * Whether a report can need signing without building it: it was never signed, its job
 * isn't complete (daily logs may still change), or it was saved after its newest
 * signed copy. A complete job's report, signed and untouched since, is skipped.
 */
export function mayNeedSigning(r: { jobComplete: boolean; updatedAt: string; latestSignedAt: string | null }): boolean {
  return r.latestSignedAt === null || !r.jobComplete || Date.parse(r.updatedAt) > Date.parse(r.latestSignedAt);
}
