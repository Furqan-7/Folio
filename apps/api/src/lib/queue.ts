import { QUEUES, redisConnection, type ImportJobData } from "@folio/shared";
import { Queue } from "bullmq";

export interface JobQueue {
  enqueueImport(data: ImportJobData): Promise<void>;
  close(): Promise<void>;
}

export function createJobQueue(redisUrl: string): JobQueue {
  let queue: Queue<ImportJobData> | null = null;
  const get = () => (queue ??= new Queue<ImportJobData>(QUEUES.import, { connection: redisConnection(redisUrl) }));
  return {
    async enqueueImport(data) {
      await get().add("import-book", data, {
        attempts: 3,
        backoff: { type: "exponential", delay: 30_000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      });
    },
    async close() {
      await queue?.close();
    },
  };
}
