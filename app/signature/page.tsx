import { FieldPage } from "@/components/field-page";
import { Flag } from "@/components/flag";
import { listMyFirms } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { myFullName, mySignature } from "@/lib/db/signoffs";
import { SignatureForm } from "./signature-form";

/** Only a path inside the app (never another site). */
const safeBack = (v: unknown) => (typeof v === "string" && /^\/(?!\/)[\w\-/.%?=&]*$/.test(v) ? v : "/");

/** Set up (or replace) the signature reviewers and admins sign reports with. */
export default async function SignaturePage({ searchParams }: PageProps<"/signature">) {
  const query = await searchParams;
  const user = await requireUser();
  const backHref = safeBack(query.back);
  const firms = await listMyFirms(user.id);
  if (!firms.some((f) => f.role === "admin" || f.role === "reviewer")) {
    return (
      <FieldPage back={{ href: backHref, label: "Back" }} title="Your signature">
        <Flag kind="info">Only reviewers and admins sign reports.</Flag>
      </FieldPage>
    );
  }
  const [name, current] = await Promise.all([myFullName(user.id), mySignature(user.id)]);
  return (
    <FieldPage back={{ href: backHref, label: "Back" }} title="Your signature">
      <p style={{ margin: 0 }}>Saved once, then you sign with one tap. Reports already signed keep the signature they were signed with.</p>
      {current && <Flag kind="info">You already have a saved signature. Saving a new one replaces it from now on.</Flag>}
      <SignatureForm name={name} backHref={backHref} />
    </FieldPage>
  );
}
