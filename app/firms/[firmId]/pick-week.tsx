"use client";
// The server doesn't know the reader's time zone, so the browser picks "this
// week" from its own date and adds it to the address (?week=Monday&tzo=offset).
// Never a guessed time zone; the hours wait until the browser says.
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

export function PickWeek() {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    const now = new Date();
    const tzo = now.getTimezoneOffset();
    const local = new Date(now.getTime() - tzo * 60_000);
    local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
    router.replace(`${path}?week=${local.toISOString().slice(0, 10)}&tzo=${tzo}`);
  }, [router, path]);
  return null;
}
