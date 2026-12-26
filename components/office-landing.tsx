"use client";
// After sign-in, an office person (admin or reviewer of one firm) on a wide screen goes
// straight to that firm's Dashboard. Phones and techs stay on "Your jobs". Only once per
// browser session, so "← Your firms" from the Dashboard doesn't bounce back.
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const KEY = "onefield-office-landed";

export function OfficeLanding({ dashboardHref }: { dashboardHref: string }) {
  const router = useRouter();
  useEffect(() => {
    // A narrow window doesn't use up the jump: widen it and come back home, and it goes.
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    try {
      if (sessionStorage.getItem(KEY)) return;
      sessionStorage.setItem(KEY, "1");
    } catch {
      return; // no session storage (private window): stay on the home screen
    }
    router.replace(dashboardHref);
  }, [dashboardHref, router]);
  return null;
}
