import { describe, expect, it } from "vitest";
import {
  checkRights,
  countWords,
  importRequestSchema,
  indiaLastDeathYear,
  readingMinutes,
  signUpSchema,
  slugify,
  usCutoffYear,
  splitSentences,
  chunkSentences,
} from "../src";

describe("copyright rules", () => {
  it("matches the spec's 2026 cutoffs", () => {
    expect(usCutoffYear(2026)).toBe(1930);
    expect(indiaLastDeathYear(2026)).toBe(1965);
  });

  it("passes a book public domain in both countries", () => {
    const r = checkRights({
      year: 2026,
      creators: [{ name: "Jane Austen", role: "author", deathYear: 1817 }],
      publicationYear: 1813,
    });
    expect(r.publishable).toBe(true);
    expect(r.india.status).toBe("pass");
    expect(r.us.status).toBe("pass");
  });

  it("fails a translation whose translator died too recently for India", () => {
    const r = checkRights({
      year: 2026,
      creators: [
        { name: "Leo Tolstoy", role: "author", deathYear: 1910 },
        { name: "Some Translator", role: "translator", deathYear: 1970 },
      ],
      sourceSaysUsPublicDomain: true,
    });
    expect(r.publishable).toBe(false);
    expect(r.india.status).toBe("fail");
    expect(r.india.reason).toContain("until the end of 2030");
  });

  it("treats the boundary year correctly", () => {
    const died1965 = checkRights({ year: 2026, creators: [{ name: "A", role: "author", deathYear: 1965 }], publicationYear: 1930 });
    const died1966 = checkRights({ year: 2026, creators: [{ name: "A", role: "author", deathYear: 1966 }], publicationYear: 1930 });
    expect(died1965.india.status).toBe("pass");
    expect(died1966.india.status).toBe("fail");
    const pub1931 = checkRights({ year: 2026, creators: [{ name: "A", role: "author", deathYear: 1900 }], publicationYear: 1931 });
    expect(pub1931.us.status).toBe("fail");
  });

  it("is unknown, not publishable, when a death year is missing", () => {
    const r = checkRights({ year: 2026, creators: [{ name: "A", role: "author", deathYear: null }], sourceSaysUsPublicDomain: true });
    expect(r.india.status).toBe("unknown");
    expect(r.publishable).toBe(false);
  });

  it("allows commercial open licenses but not non-commercial ones automatically", () => {
    const living = [{ name: "Indie Author", role: "author" as const, deathYear: null, living: true }];
    expect(checkRights({ year: 2026, creators: living, openLicense: "CC-BY-4.0" }).publishable).toBe(true);
    expect(checkRights({ year: 2026, creators: living, openLicense: "CC-BY-NC-4.0" }).publishable).toBe(false);
  });
});

describe("reading helpers", () => {
  it("counts words and minutes", () => {
    expect(countWords("It is a truth universally acknowledged, that a single man…")).toBe(10);
    expect(readingMinutes(0)).toBe(0);
    expect(readingMinutes(100)).toBe(1);
    expect(readingMinutes(122_000)).toBe(513);
  });

  it("slugifies titles", () => {
    expect(slugify("Pride and Prejudice")).toBe("pride-and-prejudice");
    expect(slugify("Les Misérables — Tome I")).toBe("les-miserables-tome-i");
    expect(slugify("Alice’s Adventures")).toBe("alices-adventures");
  });
});

describe("validation", () => {
  it("normalises email and rejects short passwords", () => {
    const ok = signUpSchema.safeParse({ name: " Asha ", email: " Asha@Example.COM ", password: "longenough" });
    expect(ok.success && ok.data.email).toBe("asha@example.com");
    expect(signUpSchema.safeParse({ name: "A", email: "a@b.co", password: "short" }).success).toBe(false);
  });

  it("accepts only Standard Ebooks book URLs", () => {
    expect(
      importRequestSchema.safeParse({ source: "standard_ebooks", url: "https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice" })
        .success,
    ).toBe(true);
    expect(importRequestSchema.safeParse({ source: "standard_ebooks", url: "https://example.com/x/y" }).success).toBe(false);
    expect(importRequestSchema.safeParse({ source: "gutenberg", id: "1342" }).success).toBe(true);
  });
});

describe("sentences for read-aloud", () => {
  it("splits sentences and keeps offsets into the text", () => {
    const text = "I\n\nIt is a truth universally acknowledged. Mr. Bennet replied that he had not.\n“But it is,” returned she.";
    const parts = splitSentences(text).map((p) => text.slice(p.start, p.end));
    expect(parts[0]).toBe("I");
    expect(parts).toContain("“But it is,” returned she.");
    expect(parts.join(" ")).not.toMatch(/^\s|\s$/);
    expect(parts).toContain("Mr. Bennet replied that he had not.");
  });

  it("does not end a sentence after a title such as Dr.", () => {
    const text = "It has been supposed, by Dr. Darwin, and some others. Next one.";
    expect(splitSentences(text).map((p) => text.slice(p.start, p.end))).toEqual(["It has been supposed, by Dr. Darwin, and some others.", "Next one."]);
  });

  it("never runs a sentence across a block, even without whitespace", () => {
    const text = "Chapter OneIt was dark.";
    const parts = splitSentences(text, 600, [11]).map((p) => text.slice(p.start, p.end));
    expect(parts).toEqual(["Chapter One", "It was dark."]);
  });

  it("cuts very long sentences under the limit and chunks them", () => {
    const text = `${"word, ".repeat(300)}end.`;
    const parts = splitSentences(text, 200);
    expect(parts.every((p) => p.end - p.start <= 200)).toBe(true);
    const chunks = chunkSentences(parts, 450);
    expect(chunks.every((c) => c.end - c.start <= 450)).toBe(true);
    expect(chunks.flatMap((c) => c.sentences)).toHaveLength(parts.length);
  });
});

import { addDays, emptyStreak, localDate, localTime, recordActiveDay, viewStreak, type StreakState } from "../src/habit";

describe("streak", () => {
  const run = (days: string[], s: StreakState = emptyStreak()) => days.reduce(recordActiveDay, s);

  it("counts days in a row and ignores repeats on the same day", () => {
    const s = run(["2027-01-01", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(s.current).toBe(3);
    expect(s.longest).toBe(3);
  });

  it("spends a freeze on one missed day and keeps the streak", () => {
    const s = run(["2027-01-01", "2027-01-02", "2027-01-04"]);
    expect(s.current).toBe(3);
    expect(s.freezesLeft).toBe(0);
    expect(s.frozenDates).toEqual(["2027-01-03"]);
  });

  it("starts again when there aren't enough freezes", () => {
    const s = run(["2027-01-01", "2027-01-02", "2027-01-05"]);
    expect(s.current).toBe(1);
    expect(s.longest).toBe(2);
    expect(s.freezesLeft).toBe(1);
  });

  it("earns a freeze every 7 days, up to 2", () => {
    const days = Array.from({ length: 21 }, (_, i) => addDays("2027-01-01", i));
    expect(run(days.slice(0, 7)).freezesLeft).toBe(2);
    expect(run(days).freezesLeft).toBe(2);
  });

  it("ignores a late heartbeat for an older day", () => {
    const s = run(["2027-01-05"]);
    expect(recordActiveDay(s, "2027-01-03")).toBe(s);
  });

  it("shows a streak at risk, frozen, or gone", () => {
    const s = run(["2027-01-01", "2027-01-02"]);
    expect(viewStreak(s, "2027-01-02")).toMatchObject({ current: 2, doneToday: true, atRisk: false });
    expect(viewStreak(s, "2027-01-03")).toMatchObject({ current: 2, atRisk: true, freezesNeeded: 0 });
    expect(viewStreak(s, "2027-01-04")).toMatchObject({ current: 2, atRisk: true, freezesNeeded: 1 });
    expect(viewStreak(s, "2027-01-05")).toMatchObject({ current: 0, atRisk: false });
  });

  it("uses the reader's time zone for the date and time", () => {
    const at = new Date("2027-01-01T20:00:00Z");
    expect(localDate(at, "Asia/Kolkata")).toBe("2027-01-02");
    expect(localDate(at, "America/New_York")).toBe("2027-01-01");
    expect(localTime(at, "Asia/Kolkata")).toEqual({ hour: 1, minute: 30 });
  });
});
