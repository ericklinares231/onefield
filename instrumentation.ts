// Starts error alerts on the server (lib/error-alerts.ts); sends nothing without NEXT_PUBLIC_SENTRY_DSN.
import * as Sentry from "@sentry/nextjs";
import { SENTRY_OPTIONS } from "@/lib/error-alerts";

export function register() {
  Sentry.init(SENTRY_OPTIONS);
}

export const onRequestError = Sentry.captureRequestError;
