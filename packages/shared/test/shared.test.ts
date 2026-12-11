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
