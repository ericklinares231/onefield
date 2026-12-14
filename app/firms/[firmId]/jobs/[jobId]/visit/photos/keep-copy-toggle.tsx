"use client";
// "Keep a copy on this phone" on the photo screen (owner, 2026-12-13): the switch,
// on by default, remembered on this phone (lib/db/photo-copy.ts).
import { useSyncExternalStore } from "react";
import { Toggle } from "@/components/toggle";
import { keepCopyOn, onKeepCopyChange, setKeepCopy } from "@/lib/db/photo-copy";

export const useKeepCopy = () => useSyncExternalStore(onKeepCopyChange, keepCopyOn, () => true);

export function KeepCopyToggle({ disabled }: { disabled: boolean }) {
  const on = useKeepCopy();
  return (
    <Toggle checked={on} disabled={disabled} onChange={setKeepCopy} hint="A backup in case something happens. iPhone: tap Save Image when the share sheet opens. No location in it.">
      Keep a copy on this phone
    </Toggle>
  );
}
