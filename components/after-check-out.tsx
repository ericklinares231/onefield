"use client";
// A check-out kept on this phone with no signal, once it's sent (from any of the visit's
// screens: each sends the waiting entries): what this phone kept for the visit is deleted,
// and on to visit details, as after a check-out with signal.
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useWaitingList } from "@/lib/db/outbox-store";
import { clearAllDrafts } from "@/lib/db/use-draft";

type Visit = { firmId: string; jobId: string; visitId: string };

export function AfterCheckOut({ firmId, jobId, visitId }: Visit) {
  const router = useRouter();
  const waitingOut = useWaitingList().find((w) => w.key === `check-out:${visitId}`);
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (waitingOut && waitingOut.refused === null) wasWaiting.current = true;
    else if (wasWaiting.current) {
      wasWaiting.current = false;
      if (!waitingOut) {
        void clearAllDrafts();
        router.push(`/firms/${firmId}/jobs/${jobId}/visits/${visitId}/details?after=checkout`);
      }
    }
  }, [waitingOut, firmId, jobId, visitId, router]);
  return null;
}
