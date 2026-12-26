import { sendSignInLink, signInPassword } from "./actions";
import styles from "./login.module.css";
import ui from "@/components/ui.module.css";
import { Flag } from "@/components/flag";
import { BrandWordmark } from "@/components/brand-wordmark";

const ERRORS: Record<string, string> = {
  email: "Enter a valid email address.",
  rate: "A sign-in link was sent very recently. Wait a minute, then try again.",
  send: "The sign-in email could not be sent. Try again in a moment.",
  link: "That sign-in link has expired or was already used. Request a new one.",
  password: "Email or password is wrong. No password yet, or forgot it? Use a sign-in link above.",
  "rate-password": "Too many tries. Wait a few minutes, or use a sign-in link.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const sent = params.sent === "1";
  const errorKey = typeof params.error === "string" ? params.error : undefined;
  const error = errorKey ? ERRORS[errorKey] : undefined;

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <BrandWordmark />
        <h1 className={ui.title}>Sign in</h1>

        {sent ? (
          <Flag kind="ok" role="status">
            Check your email for a sign-in link. It works once, on this device.
          </Flag>
        ) : (
          <form action={sendSignInLink} className={styles.form}>
            <label htmlFor="email" className={ui.label}>
              Work email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className={ui.input}
            />
            {error && (
              <Flag kind="error" role="alert">
                {error}
              </Flag>
            )}
            <button type="submit" className={ui.primary}>
              Email me a sign-in link
            </button>
          </form>
        )}
        {!sent && (
          <form action={signInPassword} className={styles.form}>
            <h2 className={ui.h2} style={{ margin: "8px 0 0" }}>
              Or use your password
            </h2>
            <label htmlFor="pw-email" className={ui.label}>
              Work email
            </label>
            <input id="pw-email" name="email" type="email" autoComplete="username" required className={ui.input} />
            <label htmlFor="pw" className={ui.label}>
              Password
            </label>
            <input id="pw" name="password" type="password" autoComplete="current-password" required className={ui.input} />
            <button type="submit" className={ui.secondary}>
              Sign in
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
