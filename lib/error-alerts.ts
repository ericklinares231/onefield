// Error alerts (owner, 2026-12-14): crashes on the live app reach Sentry, which emails
// the owner. Nothing about people or firms is sent: no cookies, headers, request
// bodies, query strings, user, or typed text; only the error, where it happened in the
// code and the page path. Off (sends nothing) until NEXT_PUBLIC_SENTRY_DSN is set.
// Shared by the browser, the server and the edge set-ups.
import type { ErrorEvent } from "@sentry/nextjs";

export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

/** Ids in a path (firms, jobs, visits) are kept; anything after "?" is dropped. */
const pathOnly = (url: string | undefined) => url?.split("?")[0];

export function scrub(event: ErrorEvent): ErrorEvent {
  delete event.user;
  if (event.request) {
    event.request = { url: pathOnly(event.request.url), method: event.request.method };
  }
  // Breadcrumbs can hold typed text (console messages, clicked labels): keep only navigation.
  event.breadcrumbs = (event.breadcrumbs ?? [])
    .filter((b) => b.category === "navigation")
    .map((b) => ({ ...b, data: { from: pathOnly(b.data?.from as string | undefined), to: pathOnly(b.data?.to as string | undefined) } }));
  delete event.extra;
  return event;
}

export const SENTRY_OPTIONS = {
  dsn: SENTRY_DSN,
  enabled: Boolean(SENTRY_DSN),
  // NEXT_PUBLIC_VERCEL_ENV reaches the browser too, so preview errors aren't tagged "production".
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  sendDefaultPii: false,
  tracesSampleRate: 0,
  beforeSend: scrub,
};
