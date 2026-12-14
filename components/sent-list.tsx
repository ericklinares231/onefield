// "Sent": who sent each signed copy, when and how (never to whom), shared by the
// daily log and the final report. `sent` null means the list couldn't load: said so,
// never shown as "not sent".
import { LocalTime } from "@/components/local-time";
import styles from "@/components/ui.module.css";
import type { SendMethod } from "@/lib/send-method";

export type SentItem = { id: string; at: string; by: string; how: SendMethod };

export function SentList({ sent }: { sent: SentItem[] | null }) {
  if (sent === null) return <span className={styles.muted}>The list of sent copies couldn&apos;t load. Reload to try again.</span>;
  if (sent.length === 0) return null;
  return (
    <div className={styles.stack}>
      <span className={styles.muted}>Sent:</span>
      {sent.map((x) => (
        <span key={x.id}>
          {x.by}, <LocalTime iso={x.at} withDate /> ({x.how === "share_sheet" ? "share sheet" : "PDF downloaded, email opened"})
        </span>
      ))}
    </div>
  );
}
