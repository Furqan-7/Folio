import { QUEUES, redisConnection, type AiJobData, type AudioJobData, type HabitJobData, type ImportJobData, type SubmissionJobData } from "@folio/shared";
import { Queue } from "bullmq";

export interface JobQueue {
  enqueueImport(data: ImportJobData): Promise<void>;
  enqueueAudio(data: AudioJobData): Promise<void>;
  enqueueAi(data: AiJobData): Promise<void>;
  enqueueHabit(data: HabitJobData): Promise<void>;
  enqueueSubmission(data: SubmissionJobData): Promise<void>;
  close(): Promise<void>;
}

const RETRIES = { attempts: 3, backoff: { type: "exponential", delay: 30_000 }, removeOnComplete: 1000, removeOnFail: 5000 } as const;

export function createJobQueue(redisUrl: string): JobQueue {
  const queues = new Map<string, Queue>();
  const get = (name: string) => {
    let q = queues.get(name);
    if (!q) queues.set(name, (q = new Queue(name, { connection: redisConnection(redisUrl) })));
    return q;
  };
  return {
    async enqueueImport(data) {
      await get(QUEUES.import).add("import-book", data, RETRIES);
    },
    async enqueueAudio(data) {
      // Audio jobs resume where they stopped, so retries are cheap; give rate limits room.
      await get(QUEUES.audio).add("generate-audio", data, { ...RETRIES, attempts: 5, backoff: { type: "exponential", delay: 60_000 } });
    },
    async enqueueAi(data) {
      // AI jobs also keep finished steps across retries.
      await get(QUEUES.ai).add("ai", data, { ...RETRIES, attempts: 5, backoff: { type: "exponential", delay: 60_000 } });
    },
    async enqueueHabit(data) {
      await get(QUEUES.habit).add(data.kind, data, RETRIES);
    },
    async enqueueSubmission(data) {
      await get(QUEUES.submission).add(data.kind, data, RETRIES);
    },
    async close() {
      await Promise.all([...queues.values()].map((q) => q.close()));
    },
  };
}
