import { OfficeShell } from "@/components/office-shell";
import { listMyFirms } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { myFullName } from "@/lib/db/signoffs";
import { listSidebarJobs } from "@/lib/db/sidebar";

/**
 * Every firm page. For the office (admins and reviewers), the desktop sidebar and top
 * bar around the page (components/office-shell.tsx; on a phone only the page shows).
 * Techs get the page alone. Each page still checks the person and their role itself.
 */
export default async function FirmLayout({ children, params }: LayoutProps<"/firms/[firmId]">) {
  const { firmId } = await params;
  const user = await requireUser();
  const firm = (await listMyFirms(user.id)).find((f) => f.firmId === firmId);
  if (!firm || firm.role === "tech") return children;
  const [jobs, name] = await Promise.all([listSidebarJobs(firmId), myFullName(user.id)]);
  return (
    <OfficeShell firmId={firmId} firmName={firm.firmName} isAdmin={firm.role === "admin"} who={name?.trim() || user.email || "Signed in"} jobs={jobs}>
      {children}
    </OfficeShell>
  );
}
