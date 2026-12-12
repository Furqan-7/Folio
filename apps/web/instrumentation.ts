import * as Sentry from "@sentry/nextjs";
import { SENTRY_DATA_COLLECTION } from "@folio/shared";

/** Server-side error monitoring, only when SENTRY_DSN is set. Nothing about the reader is sent. */
export function register() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn || process.env.NEXT_RUNTIME !== "nodejs") return;
  Sentry.init({ dsn, environment: process.env.NODE_ENV, dataCollection: SENTRY_DATA_COLLECTION, includeServerName: false, tracesSampleRate: 0 });
}

export const onRequestError = Sentry.captureRequestError;
