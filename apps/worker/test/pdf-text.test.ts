import { describe, expect, it } from "vitest";
import { parsePdf, repairText } from "../src/submissions/pdf";
import { makePdf } from "./pdf-fixture";

const good = "गाँव के किनारे एक पुराना कुआँ था। अध्याय में सामाजिक स्थिति और किताब की बातें थीं। समिति ने विद्यालय खोला। ".repeat(4);

describe("repairing PDF text", () => {
  it("leaves Hindi that is already in reading order alone", () => {
    const r = repairText([good]);
    expect(r.pages[0]).toBe(good);
    expect(r.reordered).toBe(false);
  });

  it("puts ि back after its consonant cluster and joins split conjuncts", () => {
    // How a PDF stores it: ि drawn before the consonant, and a space after each ्.
    const drawn = "गाँव के िकनारे एक पुराना कुआँ था। अध् याय म सामािजक िस्थित और िकताब की बात थ। सिमित ने िवद्यालय खोला। ".repeat(4);
    const r = repairText([drawn]);
    expect(r.reordered).toBe(true);
    expect(r.pages[0]).toContain("किनारे");
    expect(r.pages[0]).toContain("अध्याय");
    expect(r.pages[0]).toContain("सामाजिक");
    expect(r.pages[0]).toContain("स्थित");
    expect(r.pages[0]).toContain("समिति");
    expect(r.pages[0]).toContain("विद्यालय");
  });

  it("removes and counts characters the PDF has no letter for", () => {
    const r = repairText(["the \u0000ne fi�h"]);
    expect(r.pages[0]).toBe("the ne fih");
    expect(r.unreadable).toBe(2);
  });
});

describe("contents pages", () => {
  it("doesn't take a table of contents line for a chapter heading", async () => {
    const body = (w: string) => Array.from({ length: 30 }, (_, i) => `The ${w} keeper walked the long road home on evening ${i + 1}, and the hills were quiet.`);
    const p = await parsePdf(makePdf([["CONTENTS", "Chapter I ........ 3", "Chapter II ........ 9"], ["CHAPTER I", ...body("lamp")], ["CHAPTER II", ...body("road")]]));
    expect(p.chapters.map((c) => c.title)).toEqual(["Opening", "CHAPTER I", "CHAPTER II"]);
    expect(p.chapters[0]!.html).toContain("Chapter I ........ 3");
  });
});

describe("broken words", () => {
  it("joins a word hyphenated across lines, hyphen", async () => {
    const filler = Array.from({ length: 20 }, () => "The harbour lay still under a pale sky and the boats knocked softly against the wall.");
    const p = await parsePdf(makePdf([["CHAPTER I", "Martha kept the lamp in the win-", "dow every night, and the fishermen came talk-", "ing up the lane.", ...filler], ["CHAPTER II", ...filler]]));
    expect(p.chapters[0]!.html).toContain("lamp in the window every night");
    expect(p.chapters[0]!.html).toContain("came talking up");
  });
});
