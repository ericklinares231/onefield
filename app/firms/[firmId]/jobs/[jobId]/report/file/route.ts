// Downloads a signed final report as a Word file (?signoff=<id>), exactly as it
// was signed, with every daily log it appends. Checks who is asking first (the
// firm's office, or a tech on the job); the database decides what they can
// read. Never cached: it holds firm data.
import { notFound } from "next/navigation";
import { getFinalReport, listFinalSignoffs } from "@/lib/db/final-reports";
import { readSignatureImage } from "@/lib/db/signoff-secret";
import type { SignedBy } from "@/lib/reports/daily-log-docx";
import { finalReportDocx } from "@/lib/reports/final-report-docx";
import type { SignedFinalReport } from "@/lib/reports/final-report-signed";
import { signedText } from "@/lib/reports/signoff";
import { requireReportJob } from "../context";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: RouteContext<"/firms/[firmId]/jobs/[jobId]/report/file">) {
  const { firmId, jobId } = await params;
  const { job } = await requireReportJob(firmId, jobId);
  const asked = new URL(request.url).searchParams.get("signoff");
  if (!asked) notFound();
  const report = await getFinalReport(firmId, job.id);
  if (!report) notFound();
  const found = (await listFinalSignoffs(firmId, report.id)).find((s) => s.id === asked);
  if (!found) notFound();
  const content = found.content as SignedFinalReport;

  const logSigners = new Map<string, SignedBy>();
  for (const v of content.visits) {
    if (!v.signer) continue;
    logSigners.set(v.signoffId, {
      name: v.signer.name,
      initials: v.signer.initials,
      signedAtText: signedText(v.signer.signedAt, v.signer.utcOffsetMinutes),
      signaturePng: await readSignatureImage(v.signer.signaturePath),
    });
  }
  const data = await finalReportDocx(
    content,
    { name: found.signerName, titles: found.signerTitles, signedAtText: signedText(found.signedAt, found.utcOffsetMinutes), signaturePng: await readSignatureImage(found.signaturePath) },
    logSigners,
  );
  const local = new Date(Date.parse(found.signedAt) + found.utcOffsetMinutes * 60_000).toISOString();
  const name = `Final report signed ${local.slice(0, 10)} ${local.slice(11, 13)}${local.slice(14, 16)}`;
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${name}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
