import { BrandWordmark } from "@/components/brand-wordmark";
import ui from "@/components/ui.module.css";
import styles from "../login/login.module.css";
import { iHaveAPassword } from "@/lib/db/password";
import { requireUser } from "@/lib/db/session";
import { PasswordForm } from "./password-form";

/**
 * Create a password (after a sign-in link, when the person has none yet) or change it.
 * "Not now" goes to the home screen; the app asks again at the next link sign-in.
 */
export default async function SetPasswordPage() {
  const user = await requireUser();
  const changing = await iHaveAPassword();
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <BrandWordmark />
        <h1 className={ui.title}>{changing ? "Change your password" : "Create a password"}</h1>
        <p className={ui.muted} style={{ margin: 0 }}>
          {changing
            ? `For ${user.email}.`
            : `So next time you can sign in with ${user.email} and a password, without waiting for an email. Sign-in links keep working too.`}
        </p>
        <PasswordForm changing={changing} />
      </div>
    </main>
  );
}
