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
    reply.header("accept-ranges", "bytes");
    // Audio players seek with Range requests.
    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ""));
    if (range && (range[1] || range[2])) {
      const size = info.size;
      let start = range[1] ? Number(range[1]) : size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : size - 1;
      start = Math.max(0, start);
      end = Math.min(end, size - 1);
      if (start > end || start >= size) {
        reply.header("content-range", `bytes */${size}`);
        return reply.code(416).send();
      }
      reply.code(206);
      reply.header("content-range", `bytes ${start}-${end}/${size}`);
      reply.header("content-length", end - start + 1);
      return reply.send(createReadStream(file, { start, end }));
    }
    reply.header("content-length", info.size);
    return reply.send(createReadStream(file));
  });
};
