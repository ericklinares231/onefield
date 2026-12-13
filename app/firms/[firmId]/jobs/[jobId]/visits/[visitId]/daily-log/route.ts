// Downloads a visit's Daily Log and Data Sheet as one Word file, or as a PDF
// with ?format=pdf (draft until reviewer sign-off). Checks who is asking first;
// the database decides whose visits they can read (the firm's office, or the
// tech's own). Never cached: it holds firm data.
import { notFound } from "next/navigation";
import { loadDailyLog } from "@/lib/db/daily-log";
import { getVisit } from "@/lib/db/visits";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { type SignedBy, visitPaperworkDocx } from "@/lib/reports/daily-log-docx";
import { UnprintableError, visitPaperworkPdf } from "@/lib/reports/daily-log-pdf";
import { readSignatureImage } from "@/lib/db/signoff-secret";
import { contentHash, listSignoffs, type Signoff } from "@/lib/db/signoffs";
import type { SignedContent } from "@/lib/reports/signoff";
import { signedText } from "@/lib/reports/signoff";

export const dynamic = "force-dynamic";

const KINDS = {
  docx: { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", make: visitPaperworkDocx },
  pdf: { type: "application/pdf", make: visitPaperworkPdf },
} as const;

export async function GET(request: Request, { params }: RouteContext<"/firms/[firmId]/jobs/[jobId]/visits/[visitId]/daily-log">) {
  const { firmId, jobId, visitId } = await params;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const query = new URL(request.url).searchParams;
  const ext = query.get("format") === "pdf" ? "pdf" : "docx";

  const file = async (content: SignedContent, s: Signoff | null, name: string) => {
    const signed: SignedBy | null = s && {
      name: s.signerName,
      initials: s.signerInitials,
      signedAtText: signedText(s.signedAt, s.signerUtcOffsetMinutes),
      signaturePng: await readSignatureImage(s.signaturePath),
    };
    try {
      const data = await KINDS[ext].make(content.log, content.sheet, firm.firmName, signed);
      return new Response(new Uint8Array(data), {
        headers: { "Content-Type": KINDS[ext].type, "Content-Disposition": `attachment; filename="${name}.${ext}"`, "Cache-Control": "private, no-store" },
      });
    } catch (e) {
      if (e instanceof UnprintableError) return plain(e.message, 422);
      throw e;
    }
  };

  // ?signoff=<id>: that signed copy exactly as it was signed, whatever the visit holds now.
  const asked = query.get("signoff");
  if (asked) {
    if (!(await getVisit(firmId, jobId, visitId))) notFound();
    const found = (await listSignoffs(firmId, visitId)).find((x) => x.id === asked);
    if (!found) notFound();
    // Named by when it was signed, in the signer's time zone ("Daily log signed 2026-12-13 1335").
    const local = new Date(Date.parse(found.signedAt) + found.signerUtcOffsetMinutes * 60_000).toISOString();
    return file(found.content, found, `Daily log signed ${local.slice(0, 10)} ${local.slice(11, 13)}${local.slice(14, 16)}`);
  }

  // Otherwise: the signed copy when the newest sign-off still matches the visit; else the draft as it is now.
  const result = await loadDailyLog(firmId, jobId, visitId);
  if (!result) notFound();
  if (!result.ok) return plain(result.problem, 409);
  const content = { log: result.log, sheet: result.sheet };
  const latest = (await listSignoffs(firmId, visitId))[0];
  const signedNow = latest && latest.contentHash === contentHash(content) ? latest : null;
  return file(content, signedNow, `Daily log ${result.reportDate}${signedNow ? " (signed)" : " DRAFT"}`);
}

function plain(text: string, status: number) {
  return new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" } });
}
