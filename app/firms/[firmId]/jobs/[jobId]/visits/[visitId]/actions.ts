"use server";

import { workerLabel } from "@/lib/checks/worker";
import { revalidatePath } from "next/cache";
import { loadDailyLog } from "@/lib/db/daily-log";
import { requireFirmRole } from "@/lib/db/memberships";
import { writeSignoff } from "@/lib/db/signoff-secret";
import { contentHash, myFullName, mySignature } from "@/lib/db/signoffs";
import { initialsOf, signBlockers, type SignedContent } from "@/lib/reports/signoff";
import { listVisitSamples } from "@/lib/db/samples";
import { requireUser } from "@/lib/db/session";
import { getVisit } from "@/lib/db/visits";
import { listJobWorkers, revealWorkerIdentities } from "@/lib/db/workers";

export type RevealedWorker =
  | { label: string; name: string; last4: string }
  /** Why there's nothing to show, in plain words for the reviewer. */
  | { label: string; note: string };

/**
 * The names and SSN last 4 of the workers on this visit's samples, for the
 * firm's reviewer or admin only. Each view is logged before anything is read
 * (lib/db/workers.ts). Never cached; never sent to the AI.
 */
export async function revealVisitWorkers(firmId: string, jobId: string, visitId: string): Promise<{ ok: true; workers: RevealedWorker[] } | { ok: false; message: string }> {
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  const visit = await getVisit(firmId, jobId, visitId);
  if (!visit) return { ok: false, message: "This visit wasn't found." };
  const [samples, workers] = await Promise.all([listVisitSamples(firmId, visitId), listJobWorkers(firmId, jobId)]);
  const onVisit = workers.filter((w) => samples.some((s) => s.workerId === w.id));
  try {
    const found = await revealWorkerIdentities(firmId, onVisit.filter((w) => !w.identityDeletedAt).map((w) => w.id));
    return {
      ok: true,
      workers: onVisit.map((w) => {
        const label = workerLabel(w);
        if (w.identityDeletedAt) return { label, note: "identity deleted on the firm's schedule" };
        const id = found.find((f) => f.workerId === w.id);
        if (!id) return { label, note: "no name and SSN last 4 on record. Ask the tech who took the sample." };
        if ("unreadable" in id) return { label, note: "the stored details can't be read (damaged, or saved with another key). Tell your admin." };
        return { label, name: id.name, last4: id.last4 };
      }),
    };
  } catch (e) {
    console.error("Worker identities not shown:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, message: "Worker names couldn't be shown right now. Try again; if it keeps failing, tell your admin." };
  }
}

/**
 * Signs the visit's Daily Log and Data Sheet with the signer's saved signature
 * (reviewers and admins). Signs exactly what was on screen: `shownHash` must
 * match the log as it is now. Nothing missing is allowed (no samples not
 * counted yet). The sign-off is written by the server only.
 */
export async function signVisitLog(firmId: string, jobId: string, visitId: string, shownHash: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const user = await requireUser();
  const me = await requireFirmRole(user.id, firmId, ["admin", "reviewer"]);
  const [name, signature, daily] = await Promise.all([myFullName(user.id), mySignature(user.id), loadDailyLog(firmId, jobId, visitId)]);
  if (!name) return { ok: false, message: "Add your full name first (Team page): it goes on the signed report." };
  const initials = initialsOf(name);
  if (!initials) return { ok: false, message: "Your name needs letters for your initials." };
  if (!signature) return { ok: false, message: "Set up your signature first." };
  if (!daily) return { ok: false, message: "This visit wasn't found." };
  if (!daily.ok) return { ok: false, message: daily.problem };
  const content: SignedContent = { log: daily.log, sheet: daily.sheet };
  const blockers = signBlockers(content);
  if (blockers.length) return { ok: false, message: `Not ready to sign:\n- ${blockers.join("\n- ")}` };
  const hash = contentHash(content);
  if (hash !== shownHash) return { ok: false, message: "The log changed while you were reading it. Reload the page and check it again." };
  const saved = await writeSignoff({
    id: crypto.randomUUID(),
    firm_id: firmId,
    job_id: jobId,
    visit_id: visitId,
    signed_by: user.id,
    signer_name: name,
    signer_initials: initials,
    signer_role: me.role === "admin" ? "admin" : "reviewer",
    signature_id: signature.id,
    content,
    content_hash: hash,
  });
  if (!saved.ok) return { ok: false, message: "Not signed. Try again." };
  revalidatePath(`/firms/${firmId}/jobs/${jobId}/visits/${visitId}`);
  return { ok: true };
}
