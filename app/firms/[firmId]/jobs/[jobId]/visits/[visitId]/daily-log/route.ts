// Downloads a visit's Daily Log and Data Sheet as one Word file (draft until reviewer sign-off).
// Checks who is asking first; the database decides whose visits they can read
// (the firm's office, or the tech's own). Never cached: it holds firm data.
import { notFound } from "next/navigation";
import { loadDailyLog } from "@/lib/db/daily-log";
import { getVisit } from "@/lib/db/visits";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { visitPaperworkDocx } from "@/lib/reports/daily-log-docx";
import { readSignatureImage } from "@/lib/db/signoff-secret";
import { contentHash, listSignoffs } from "@/lib/db/signoffs";
import { signedText } from "@/lib/reports/signoff";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: RouteContext<"/firms/[firmId]/jobs/[jobId]/visits/[visitId]/daily-log">) {
  const { firmId, jobId, visitId } = await params;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const signedFile = (x: Signoff) =>
    visitPaperworkDocx(x.content.log, x.content.sheet, firm.firmName, {
      name: x.signerName,
      initials: x.signerInitials,
      signedAtText: signedText(x.signedAt, x.signerUtcOffsetMinutes),
      signaturePng: x.signaturePng,
    });

  // ?signoff=<id>: that signed copy exactly as it was signed, whatever the visit holds now.
  const asked = new URL(request.url).searchParams.get("signoff");
  if (asked) {
    if (!(await getVisit(firmId, jobId, visitId))) notFound();
    const found = (await listSignoffs(firmId, visitId)).find((x) => x.id === asked);
    if (!found) notFound();
    const file = await signedFile({ ...found, signaturePng: await readSignatureImage(found.signaturePath) });
    // Named by when it was signed, in the signer's time zone ("Daily log signed 2026-12-13 1335.docx").
    const local = new Date(Date.parse(found.signedAt) + found.signerUtcOffsetMinutes * 60_000).toISOString();
    return download(file, `Daily log signed ${local.slice(0, 10)} ${local.slice(11, 13)}${local.slice(14, 16)}.docx`);
  }

  // Otherwise: the signed copy when the newest sign-off still matches the visit; else the draft as it is now.
  const result = await loadDailyLog(firmId, jobId, visitId);
  if (!result) notFound();
  if (!result.ok) {
    return new Response(result.problem, { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" } });
  }
  const latest = (await listSignoffs(firmId, visitId))[0];
  const signedNow = latest && latest.contentHash === contentHash({ log: result.log, sheet: result.sheet }) ? latest : null;
  const file = signedNow
    ? await signedFile({ ...signedNow, signaturePng: await readSignatureImage(signedNow.signaturePath) })
    : await visitPaperworkDocx(result.log, result.sheet, firm.firmName);
  return download(file, `Daily log ${result.reportDate}${signedNow ? " (signed)" : " DRAFT"}.docx`);
}

type Signoff = Awaited<ReturnType<typeof listSignoffs>>[number] & { signaturePng: Uint8Array };

function download(file: Buffer, name: string) {
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
