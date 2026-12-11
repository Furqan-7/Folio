import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Integration tests run against a real Postgres (TEST_DATABASE_URL), one file at a time.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
