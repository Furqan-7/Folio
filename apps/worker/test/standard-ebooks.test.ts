import { describe, expect, it } from "vitest";
import type { Fetcher, FetchOptions } from "../src/sources/fetch";
import { downloadStandardEbooksEpub } from "../src/sources/standard-ebooks";

const URL_ = "https://standardebooks.org/ebooks/jane-austen/emma/downloads/jane-austen_emma.epub";
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0]);
const page = (to: string) =>
  Buffer.from(`<?xml version="1.0"?><html><head><meta http-equiv="refresh" content="0; url=${to}" /></head></html>`);

describe("downloadStandardEbooksEpub", () => {
  it("returns the file when it comes straight away", async () => {
    const fetcher: Fetcher = async () => ZIP;
    expect(await downloadStandardEbooksEpub(fetcher, URL_)).toBe(ZIP);
  });

  it("follows the download page's refresh, sending back its cookie", async () => {
    const calls: { url: string; cookie?: string }[] = [];
    const fetcher: Fetcher = async (url, opts?: FetchOptions) => {
      calls.push({ url, cookie: opts?.cookies?.get("download-count") });
      if (calls.length === 1) {
        opts?.cookies?.set("download-count", "1");
        return page("/ebooks/jane-austen/emma/downloads/jane-austen_emma.epub?download-token=abc&amp;x=1");
      }
      return ZIP;
    };
    expect(await downloadStandardEbooksEpub(fetcher, URL_)).toBe(ZIP);
    expect(calls[1]).toEqual({ url: `${URL_}?download-token=abc&x=1`, cookie: "1" });
  });

  it("refuses a refresh to another file or host", async () => {
    const fetcher: Fetcher = async () => page("https://example.com/other.epub");
    await expect(downloadStandardEbooksEpub(fetcher, URL_)).rejects.toThrow(/unexpected/);
  });

  it("fails clearly when no file arrives", async () => {
    const fetcher: Fetcher = async () => Buffer.from("<html>nope</html>");
    await expect(downloadStandardEbooksEpub(fetcher, URL_)).rejects.toThrow(/did not send/);
  });
});
