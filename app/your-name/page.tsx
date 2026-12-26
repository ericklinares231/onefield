import { BrandWordmark } from "@/components/brand-wordmark";
import ui from "@/components/ui.module.css";
import styles from "../login/login.module.css";
import { safeNext } from "@/lib/checks/person-name";
import { requireUser } from "@/lib/db/session";
import { myFullName } from "@/lib/db/signoffs";
import { NameForm } from "./name-form";

/**
 * Your full name, as it prints on the daily log (the Industrial Hygienist) and under
 * your signature. Asked before your first check-in and before you sign; also from home.
 */
export default async function YourNamePage({ searchParams }: PageProps<"/your-name">) {
  const { next } = await searchParams;
  const user = await requireUser();
  const current = await myFullName(user.id);
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <BrandWordmark />
        <h1 className={ui.title}>Your name</h1>
        <p className={ui.muted} style={{ margin: 0 }}>
          It prints on the daily log and under your signature, so use your full name as it should appear on reports.
        </p>
        <NameForm current={current} next={safeNext(next)} />
      </div>
    </main>
  );
}
