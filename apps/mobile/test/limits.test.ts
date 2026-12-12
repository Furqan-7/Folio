import { describe, expect, it } from "vitest";
import { canDownloadMore, clock, hoursAndMinutes } from "../lib/limits";

describe("download limits", () => {
  it("keeps free readers to their plan's books", () => {
    expect(canDownloadMore("free", ["a", "b"], "c")).toBe(true);
    expect(canDownloadMore("free", ["a", "b", "c"], "d")).toBe(false);
    expect(canDownloadMore("free", ["a", "b", "c"], "b")).toBe(true);
    expect(canDownloadMore("premium", Array.from({ length: 50 }, (_, i) => String(i)), "x")).toBe(true);
  });
});

describe("formatting", () => {
  it("formats minutes and clocks", () => {
    expect(hoursAndMinutes(45)).toBe("45 min");
    expect(hoursAndMinutes(125)).toBe("2 h 5 min");
    expect(clock(65)).toBe("1:05");
    expect(clock(3725)).toBe("1:02:05");
  });
});
