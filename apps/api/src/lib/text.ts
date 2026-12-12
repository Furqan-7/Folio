import { chapterText } from "@folio/ai";
import type { Storage } from "@folio/storage";
import { HttpError } from "../app";

/** A chapter's text exactly as the reader counts it. */
export async function loadChapterText(storage: Storage, textUrl: string) {
  const key = storage.keyFromUrl(textUrl);
  if (!key) throw new HttpError(500, "That chapter's text isn't in Folio's storage.");
  return chapterText((await storage.getPublic(key)).toString("utf8"));
}
