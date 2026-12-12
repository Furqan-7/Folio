import { Directory, File, Paths } from "expo-file-system";

/** Small JSON values kept on the device (settings, queued heartbeats). Not for secrets. */
const dir = new Directory(Paths.document, "state");

function file(key: string) {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, `${key.replace(/[^a-z0-9_-]/gi, "_")}.json`);
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const f = file(key);
    return f.exists ? (JSON.parse(f.textSync()) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    const f = file(key);
    if (!f.exists) f.create();
    f.write(JSON.stringify(value));
  } catch {
    // No file system (the web preview): the value isn't kept.
  }
}

export function removeJson(key: string) {
  const f = file(key);
  if (f.exists) f.delete();
}
