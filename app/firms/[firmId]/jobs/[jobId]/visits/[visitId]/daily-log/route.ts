// Downloads a visit's Daily Log and Data Sheet as one Word file (draft until reviewer sign-off).
// Checks who is asking first; the database decides whose visits they can read
// (the firm's office, or the tech's own). Never cached: it holds firm data.
import { notFound } from "next/navigation";
import { loadDailyLog } from "@/lib/db/daily-log";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { visitPaperworkDocx } from "@/lib/reports/daily-log-docx";
import { readSignatureImage } from "@/lib/db/signoff-secret";
import { contentHash, listSignoffs } from "@/lib/db/signoffs";
import { signedText } from "@/lib/reports/signoff";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: RouteContext<"/firms/[firmId]/jobs/[jobId]/visits/[visitId]/daily-log">) {
  const { firmId, jobId, visitId } = await params;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const result = await loadDailyLog(firmId, jobId, visitId);
  if (!result) notFound();
  if (!result.ok) {
    return new Response(result.problem, { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" } });
  }
  // The signed copy when the newest sign-off still matches; otherwise the draft as it is now.
  const signoffs = await listSignoffs(firmId, visitId);
  const latest = signoffs[0];
  const signedNow = latest && latest.contentHash === contentHash({ log: result.log, sheet: result.sheet }) ? latest : null;
  const file = signedNow
    ? await visitPaperworkDocx(signedNow.content.log, signedNow.content.sheet, firm.firmName, {
        name: signedNow.signerName,
        initials: signedNow.signerInitials,
        signedAtText: signedText(signedNow.signedAt, result.utcOffsetMinutes),
        signaturePng: await readSignatureImage(signedNow.signaturePath),
      })
    : await visitPaperworkDocx(result.log, result.sheet, firm.firmName);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="Daily log ${result.reportDate}${signedNow ? " (signed)" : " DRAFT"}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
