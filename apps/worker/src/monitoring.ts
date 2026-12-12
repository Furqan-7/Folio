import * as Sentry from "@sentry/node";
import { SENTRY_DATA_COLLECTION } from "@folio/shared";
import type { Worker } from "bullmq";

let on = false;

/** Error monitoring with Sentry, only when SENTRY_DSN is set. Sends the error and the queue name, never job data. */
export function startMonitoring(dsn: string | undefined, environment: string) {
  if (!dsn) return;
  Sentry.init({ dsn, environment, dataCollection: SENTRY_DATA_COLLECTION, includeServerName: false, tracesSampleRate: 0 });
  on = true;
}

/** Reports a worker's failed jobs and connection errors. */
export function watch(worker: Worker, queue: string) {
  worker.on("failed", (job, err) => {
    if (on) Sentry.captureException(err, { tags: { service: "worker", queue }, extra: { attempts: job?.attemptsMade ?? null } });
  });
  worker.on("error", (err) => {
    if (on) Sentry.captureException(err, { tags: { service: "worker", queue } });
  });
}
