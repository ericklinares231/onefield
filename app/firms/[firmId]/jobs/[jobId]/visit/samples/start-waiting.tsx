"use client";
// After Start pump with no signal (offline step A): the start waits on the phone.
// This screen shows it (and everything else waiting), with Stop pump.
import Link from "next/link";
import { BottomBar, FieldPage } from "@/components/field-page";
import f from "@/components/field.module.css";
import styles from "@/components/ui.module.css";
import { WaitingPanel } from "@/components/waiting-panel";
import { WaitingSamples } from "@/components/waiting-samples";

export function StartWaiting({ firmId, visitId, visitHref }: { firmId: string; visitId: string; visitHref: string }) {
  return (
    <FieldPage back={{ href: visitHref, label: "Today's visit" }} title="Start a sample">
      <WaitingPanel />
      <WaitingSamples firmId={firmId} visitId={visitId} />
      <BottomBar>
        <Link href={visitHref} className={`${styles.secondary} ${f.buttonLink}`}>
          Back to today&apos;s visit
        </Link>
      </BottomBar>
    </FieldPage>
  );
}
