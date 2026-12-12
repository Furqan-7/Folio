import { describe, expect, it } from "vitest";
import { ago, challengeProgress, challengeWhen, feedLine, initials } from "../lib/social";

const book = { title: "Emma" } as never;

describe("feed lines", () => {
  it("says what happened, in plain words", () => {
    expect(feedLine({ kind: "reading", book, badge: null, rating: null })).toBe("started Emma");
    expect(feedLine({ kind: "finished", book, badge: null, rating: null })).toBe("finished Emma");
    expect(feedLine({ kind: "want", book, badge: null, rating: null })).toBe("wants to read Emma");
    expect(feedLine({ kind: "review", book, badge: null, rating: 4 })).toBe("rated Emma 4 out of 5");
    expect(feedLine({ kind: "badge", book: null, badge: { id: "w", title: "Week streak" }, rating: null })).toBe("earned Week streak");
  });
});

describe("times", () => {
  const now = Date.parse("2026-12-12T12:00:00Z");
  it("counts minutes, hours and days", () => {
    expect(ago("2026-12-12T11:59:50Z", now)).toBe("just now");
    expect(ago("2026-12-12T11:45:00Z", now)).toBe("15 min ago");
    expect(ago("2026-12-12T07:00:00Z", now)).toBe("5 h ago");
    expect(ago("2026-12-11T12:00:00Z", now)).toBe("1 day ago");
    expect(ago("2026-12-01T12:00:00Z", now)).toMatch(/1 Dec/);
  });
});

describe("challenges", () => {
  it("shows progress toward the target", () => {
    expect(challengeProgress("minutes", 90, 600)).toEqual({ label: "1 h 30 min of 10 h", share: 0.15 });
    expect(challengeProgress("books", 3, 2)).toEqual({ label: "3 of 2 books", share: 1 });
    expect(challengeProgress("books", 0, 1).label).toBe("0 of 1 book");
  });
  it("says when it runs", () => {
    expect(challengeWhen({ state: "running", daysLeft: 1, startsOn: "", endsOn: "" })).toBe("Last day");
    expect(challengeWhen({ state: "running", daysLeft: 9, startsOn: "", endsOn: "" })).toBe("9 days left");
    expect(challengeWhen({ state: "ended", daysLeft: 0, startsOn: "2026-11-01", endsOn: "2026-11-30" })).toBe("Ended 2026-11-30");
  });
});

describe("initials", () => {
  it("takes the first and last name", () => {
    expect(initials("Sana Iyer")).toBe("SI");
    expect(initials("ravi")).toBe("R");
    expect(initials("  ")).toBe("?");
  });
});
