// Downloads a visit's Daily Log and Data Sheet as one Word file (draft until reviewer sign-off).
// Checks who is asking first; the database decides whose visits they can read
// (the firm's office, or the tech's own). Never cached: it holds firm data.
import { notFound } from "next/navigation";
import { loadDailyLog } from "@/lib/db/daily-log";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { visitPaperworkDocx } from "@/lib/reports/daily-log-docx";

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
  const file = await visitPaperworkDocx(result.log, result.sheet, firm.firmName);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="Daily log ${result.reportDate}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
