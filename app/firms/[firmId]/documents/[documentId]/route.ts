// Opens a job document: checks who is asking, then sends them to a link that
// works for 10 minutes. Add ?page=3 to open on that page.
import { notFound, redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { documentLink } from "@/lib/db/documents";
import { requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";

export async function GET(request: NextRequest, { params }: RouteContext<"/firms/[firmId]/documents/[documentId]">) {
  const { firmId, documentId } = await params;
  const user = await requireUser();
  await requireFirmRole(user.id, firmId, ["admin", "reviewer", "tech"]);
  const pageText = request.nextUrl.searchParams.get("page");
  const page = pageText && /^\d{1,4}$/.test(pageText) ? Number(pageText) : null;
  const link = await documentLink(firmId, documentId, page);
  if (!link) notFound();
  redirect(link);
}
