import { sendSignInLink } from "./actions";
import styles from "./login.module.css";

const ERRORS: Record<string, string> = {
  email: "Enter a valid email address.",
  rate: "The sign-in email limit has been reached for now. Try again later; it can take up to an hour.",
  send: "The sign-in email could not be sent. Try again in a moment.",
  link: "That sign-in link has expired or was already used. Request a new one.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const sent = params.sent === "1";
  const errorKey = typeof params.error === "string" ? params.error : undefined;
  const error = errorKey ? ERRORS[errorKey] : undefined;

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <span className={styles.brand}>OneField</span>
        <h1 className={styles.title}>Sign in</h1>

        {sent ? (
          <p className={styles.notice}>
            Check your email for a sign-in link. It works once, on this device.
          </p>
        ) : (
          <form action={sendSignInLink} className={styles.form}>
            <label htmlFor="email" className={styles.label}>
              Work email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className={styles.input}
            />
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            <button type="submit" className={styles.button}>
              Email me a sign-in link
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
