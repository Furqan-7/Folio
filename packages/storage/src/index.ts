import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Two areas:
 * - public: chapter text, covers, audio. Served from CloudFront (or /files in local development).
 *   Keys are never reused, so files can be cached forever.
 * - private: original uploads and source files. Never served directly.
 */
export interface Storage {
  driver: "local" | "s3";
  putPublic(key: string, body: Buffer | string, contentType: string): Promise<string>;
  putPrivate(key: string, body: Buffer | string, contentType: string): Promise<void>;
  getPrivate(key: string): Promise<Buffer>;
  /** Removes a file. Missing files are not an error. */
  remove(area: "public" | "private", key: string): Promise<void>;
  /** Reads back a public file (chapter text for audio and summaries). */
  getPublic(key: string): Promise<Buffer>;
  publicUrl(key: string): string;
  /** The key of a URL publicUrl made, or null if it isn't one of ours. */
  keyFromUrl(url: string): string | null;
  /** Local driver only: absolute path of a public file, or null if the key is unsafe. */
  localPublicPath?(key: string): string | null;
}

export interface StorageConfig {
  STORAGE_DRIVER: "local" | "s3";
  PUBLIC_FILES_URL: string;
  LOCAL_STORAGE_DIR?: string;
  S3_PUBLIC_BUCKET?: string;
  S3_PRIVATE_BUCKET?: string;
  S3_REGION?: string;
  S3_ENDPOINT?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
}

const IMMUTABLE = "public, max-age=31536000, immutable";

export function safeKey(key: string): string | null {
  const k = key.replace(/^\/+/, "");
  if (!k || k.includes("\0") || k.split("/").some((part) => part === ".." || part === "." || part === "")) return null;
  return k;
}

export function createStorage(config: StorageConfig): Storage {
  const base = config.PUBLIC_FILES_URL.replace(/\/+$/, "");
  const publicUrl = (key: string) => `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;
  const keyFromUrl = (url: string) => {
    if (!url.startsWith(`${base}/`)) return null;
    try {
      return safeKey(url.slice(base.length + 1).split("/").map(decodeURIComponent).join("/"));
    } catch {
      return null;
    }
  };

  if (config.STORAGE_DRIVER === "local") {
    const root = path.resolve(config.LOCAL_STORAGE_DIR ?? path.resolve(process.cwd(), "../../.data/storage"));
    const resolve = (area: "public" | "private", key: string) => {
      const k = safeKey(key);
      if (!k) throw new Error(`Unsafe storage key: ${key}`);
      return path.join(root, area, k);
    };
    const put = async (area: "public" | "private", key: string, body: Buffer | string) => {
      const file = resolve(area, key);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, body);
    };
    return {
      driver: "local",
      async putPublic(key, body) {
        await put("public", key, body);
        return publicUrl(key);
      },
      async putPrivate(key, body) {
        await put("private", key, body);
      },
      getPrivate: (key) => readFile(resolve("private", key)),
      async remove(area, key) {
        await rm(resolve(area, key), { force: true });
      },
      getPublic: (key) => readFile(resolve("public", key)),
      publicUrl,
      keyFromUrl,
      localPublicPath(key) {
        const k = safeKey(key);
        return k ? path.join(root, "public", k) : null;
      },
    };
  }

  const s3 = new S3Client({
    region: config.S3_REGION,
    endpoint: config.S3_ENDPOINT || undefined,
    forcePathStyle: Boolean(config.S3_ENDPOINT),
    credentials:
      config.S3_ACCESS_KEY_ID && config.S3_SECRET_ACCESS_KEY
        ? { accessKeyId: config.S3_ACCESS_KEY_ID, secretAccessKey: config.S3_SECRET_ACCESS_KEY }
        : undefined,
  });
  const publicBucket = config.S3_PUBLIC_BUCKET;
  const privateBucket = config.S3_PRIVATE_BUCKET;
  if (!publicBucket || !privateBucket) throw new Error("S3_PUBLIC_BUCKET and S3_PRIVATE_BUCKET are required for STORAGE_DRIVER=s3");

  return {
    driver: "s3",
    async putPublic(key, body, contentType) {
      await s3.send(new PutObjectCommand({ Bucket: publicBucket, Key: key, Body: body, ContentType: contentType, CacheControl: IMMUTABLE }));
      return publicUrl(key);
    },
    async putPrivate(key, body, contentType) {
      await s3.send(
        new PutObjectCommand({ Bucket: privateBucket, Key: key, Body: body, ContentType: contentType, ServerSideEncryption: "AES256" }),
      );
    },
    async getPrivate(key) {
      const res = await s3.send(new GetObjectCommand({ Bucket: privateBucket, Key: key }));
      return Buffer.from(await res.Body!.transformToByteArray());
    },
    async remove(area, key) {
      await s3.send(new DeleteObjectCommand({ Bucket: area === "public" ? publicBucket : privateBucket, Key: key }));
    },
    async getPublic(key) {
      const res = await s3.send(new GetObjectCommand({ Bucket: publicBucket, Key: key }));
      return Buffer.from(await res.Body!.transformToByteArray());
    },
    publicUrl,
    keyFromUrl,
  };
}

export const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".epub": "application/epub+zip",
};

export function contentTypeFor(key: string): string {
  return CONTENT_TYPES[path.extname(key).toLowerCase()] ?? "application/octet-stream";
}
