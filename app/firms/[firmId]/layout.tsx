import { unstable_rethrow } from "next/navigation";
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
  // A sidebar that can't load never stops the page: the sidebar says so instead.
  const [jobs, name] = await Promise.all([
    listSidebarJobs(firmId).catch((e: unknown) => {
      unstable_rethrow(e);
      console.error(`Sidebar jobs: ${String(e)}`);
      return null;
    }),
    myFullName(user.id).catch(() => null),
  ]);
  return (
    <OfficeShell firmId={firmId} firmName={firm.firmName} isAdmin={firm.role === "admin"} who={name?.trim() || user.email || "Signed in"} jobs={jobs}>
      {children}
    </OfficeShell>
  );
}
