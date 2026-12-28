import Link from "next/link";
import { ROLES, requireFirmRole } from "@/lib/db/memberships";
import { requireUser } from "@/lib/db/session";
import { getTeam } from "@/lib/db/team";
import { cancelInvite, changeRole, inviteMember, setMemberActive } from "./actions";
import { ROLE_LABEL } from "@/components/labels";
import styles from "@/components/ui.module.css";
import { Flag } from "@/components/flag";
import { LocalTime } from "@/components/local-time";


// partial: the invitation was saved but its email was not sent (shown gold, not red).
const MESSAGES: Record<string, { text: string; ok: boolean; partial?: boolean }> = {
  invited: { text: "Invitation sent. They'll get a sign-in link by email.", ok: true },
  "email-limited": {
    text: "Invitation saved, but the email limit was reached. Ask them to sign in at the OneField address with this email later; they'll join automatically.",
    ok: false, partial: true,
  },
  "email-failed": {
    text: "Invitation saved, but the email could not be sent. Ask them to sign in with this email; they'll join automatically.",
    ok: false, partial: true,
  },
  "already-invited": { text: "That email already has an open invitation.", ok: false },
  "bad-email": { text: "Enter a valid email address.", ok: false },
  "bad-role": { text: "Choose a role.", ok: false },
  cancelled: { text: "Invitation cancelled.", ok: true },
  "role-changed": { text: "Role changed.", ok: true },
  removed: { text: "Removed from the firm. Their past work stays in the records.", ok: true },
  restored: { text: "Added back to the firm.", ok: true },
  "not-yourself": { text: "You can't change your own role or remove yourself.", ok: false },
  "last-admin": { text: "A firm needs at least one admin. Make someone else an admin first.", ok: false },
};

export default async function TeamPage({ params, searchParams }: PageProps<"/firms/[firmId]/team">) {
  const { firmId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const firm = await requireFirmRole(user.id, firmId, ["admin"]);
  const team = await getTeam(firmId);
  const now = new Date().getTime();

  const msgKey = typeof query.msg === "string" ? query.msg : undefined;
  const message = msgKey ? MESSAGES[msgKey] : undefined;

  const invite = inviteMember.bind(null, firmId);
  const cancel = cancelInvite.bind(null, firmId);
  const change = changeRole.bind(null, firmId);
  const setActive = setMemberActive.bind(null, firmId);

  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>
        ← Your firms
      </Link>
      <header className={styles.header}>
        <p className={styles.muted}>{firm.firmName}</p>
        <h1 className={styles.title}>Team</h1>
      </header>

      {message && (
        <Flag kind={message.ok ? "ok" : message.partial ? "review" : "error"} role="status">
          {message.text}
        </Flag>
      )}

      <section className={styles.card}>
        <h2 className={styles.h2}>Invite someone</h2>
        <form action={invite} className={styles.inviteForm}>
          <label htmlFor="email" className={styles.label}>
            Email
          </label>
          <input id="email" name="email" type="email" required className={styles.input} />
          <label htmlFor="role" className={styles.label}>
            Role
          </label>
          <select id="role" name="role" required defaultValue="tech" className={styles.input}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
          <button type="submit" className={styles.primary}>
            Send invitation
          </button>
        </form>
      </section>

      <section className={styles.card}>
        <h2 className={styles.h2}>Members</h2>
        <ul className={styles.list}>
          {team.members.map((m) => {
            const isMe = m.userId === user.id;
            return (
              <li key={m.userId} className={m.active ? styles.row : `${styles.row} ${styles.inactive}`}>
                <div className={styles.who}>
                  <span className={styles.name}>{m.name ?? m.email}</span>
                  {m.name && m.email && <span className={styles.muted}>{m.email}</span>}
                  {!m.active && <span className={styles.muted}>Removed</span>}
                  {isMe && <span className={styles.muted}>You</span>}
                </div>
                {isMe ? (
                  <span className={styles.badge}>{ROLE_LABEL[m.role]}</span>
                ) : (
                  <div className={styles.controls}>
                    {m.active && (
                      <form action={change} className={styles.inline}>
                        <input type="hidden" name="userId" value={m.userId} />
                        <label className={styles.srOnly} htmlFor={`role-${m.userId}`}>
                          Role for {m.email}
                        </label>
                        <select
                          id={`role-${m.userId}`}
                          name="role"
                          defaultValue={m.role}
                          className={styles.small}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className={styles.secondary}>
                          Save
                        </button>
                      </form>
                    )}
                    <form action={setActive} className={styles.inline}>
                      <input type="hidden" name="userId" value={m.userId} />
                      <input type="hidden" name="active" value={m.active ? "false" : "true"} />
                      <button type="submit" className={styles.secondary}>
                        {m.active ? "Remove" : "Add back"}
                      </button>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className={styles.card}>
        <h2 className={styles.h2}>Waiting to join</h2>
        {team.invitations.length === 0 ? (
          <p className={styles.muted}>No open invitations.</p>
        ) : (
          <ul className={styles.list}>
            {team.invitations.map((inv) => (
              <li key={inv.id} className={styles.row}>
                <div className={styles.who}>
                  <span className={styles.name}>{inv.email}</span>
                  <span className={styles.muted}>Invited as {ROLE_LABEL[inv.role]}</span>
                  {Date.parse(inv.expiresAt) > now ? (
                    <span className={styles.muted}>
                      Link expires <LocalTime iso={inv.expiresAt} withDate />
                    </span>
                  ) : (
                    <Flag kind="review">Expired. Invite them again to send a new link.</Flag>
                  )}
                </div>
                <form action={cancel}>
                  <input type="hidden" name="invitationId" value={inv.id} />
                  <button type="submit" className={styles.secondary}>
                    Cancel
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
