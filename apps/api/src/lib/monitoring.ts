import * as Sentry from "@sentry/node";
import { SENTRY_DATA_COLLECTION } from "@folio/shared";
import type { Env } from "../env";

/**
 * Error monitoring with Sentry, only when SENTRY_DSN is set. No request bodies, cookies, IP
 * addresses or user details are sent: just the error, its stack and the route.
 */
export function errorReporter(env: Pick<Env, "SENTRY_DSN" | "NODE_ENV">): ((err: Error, context: Record<string, unknown>) => void) | undefined {
  if (!env.SENTRY_DSN) return undefined;
  Sentry.init({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV, dataCollection: SENTRY_DATA_COLLECTION, includeServerName: false, tracesSampleRate: 0 });
  return (err, context) => {
    Sentry.captureException(err, { tags: { service: "api" }, extra: context });
  };
}
