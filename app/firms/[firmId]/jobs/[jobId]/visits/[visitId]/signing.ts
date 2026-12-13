import "server-only";
// What "Review and sign" shows on a visit (reviewers and admins): the hash of
// the log as it is now, what blocks signing, the status, the signer's name and
// signature preview, every sign-off, and what was sent.
import { listShares } from "@/lib/db/report-shares";
import { readSignatureImage } from "@/lib/db/signoff-secret";
import { contentHash, listSignoffs, myFullName, mySignature } from "@/lib/db/signoffs";
import { type SignedContent, signBlockers, signStatus } from "@/lib/reports/signoff";

export async function loadSigning(firmId: string, visitId: string, userId: string, content: SignedContent) {
  const hash = contentHash(content);
  const [signoffs, name, sig] = await Promise.all([listSignoffs(firmId, visitId), myFullName(userId), mySignature(userId)]);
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
  // What was sent is a side list: if it can't load, the panel still works without it.
  let sent: Awaited<ReturnType<typeof listShares>> | null = null;
  try {
    sent = await listShares(firmId, signoffs.map((x) => x.id));
  } catch (e) {
    console.error(`Sent list unavailable: ${String(e)}`);
  }
  return { hash, blockers, status, name, preview, signoffs, sent };
}
