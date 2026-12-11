import { contentTypeFor } from "@folio/storage";
import type { FastifyPluginAsync } from "fastify";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";

/** Development only (STORAGE_DRIVER=local): serves public files. In production CloudFront does this. */
export const fileRoutes: FastifyPluginAsync = async (app) => {
  app.get("/*", async (req, reply) => {
    const key = decodeURIComponent((req.params as { "*": string })["*"]);
    const file = app.deps.storage.localPublicPath?.(key);
    if (!file) return reply.code(404).send({ error: "Not found." });
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return reply.code(404).send({ error: "Not found." });
    reply.header("content-type", contentTypeFor(key));
    reply.header("cache-control", "public, max-age=3600");
    reply.header("x-content-type-options", "nosniff");
    return reply.send(createReadStream(file));
  });
};
