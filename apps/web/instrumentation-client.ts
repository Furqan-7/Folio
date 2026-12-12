import * as Sentry from "@sentry/nextjs";
import { SENTRY_DATA_COLLECTION } from "@folio/shared";

// Browser error monitoring, only when NEXT_PUBLIC_SENTRY_DSN is set at build time. It sets no
// cookies and sends no reader details: just the error, its stack and the page's path.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({ dsn, environment: process.env.NODE_ENV, dataCollection: SENTRY_DATA_COLLECTION, tracesSampleRate: 0, sendClientReports: false });
}
