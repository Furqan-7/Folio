import { describe, expect, it } from "vitest";
import { routeForUrl } from "../lib/links";

describe("routeForUrl", () => {
  it("maps web paths to app screens", () => {
    expect(routeForUrl("/read/frankenstein")).toBe("/read/frankenstein");
    expect(routeForUrl("https://folio.app/books/meditations?x=1")).toBe("/book/meditations");
    expect(routeForUrl("/me/profile")).toBe("/profile");
    expect(routeForUrl("/library")).toBe("/explore");
    expect(routeForUrl(null)).toBe("/");
    expect(routeForUrl("/somewhere-else")).toBe("/");
  });

  it("maps social paths, keeping a club or challenge invite", () => {
    expect(routeForUrl("/u/mira_k")).toBe("/u/mira_k");
    expect(routeForUrl("/clubs/slow-readers")).toBe("/clubs/slow-readers");
    expect(routeForUrl("https://folio.app/clubs/slow-readers?invite=AbC123")).toBe("/clubs/slow-readers?invite=AbC123");
    expect(routeForUrl("/challenges/8c1d2f0e-1111-4a4a-9b9b-000000000001")).toBe("/challenges/8c1d2f0e-1111-4a4a-9b9b-000000000001");
    expect(routeForUrl("/clubs")).toBe("/clubs");
    expect(routeForUrl("/me/challenges")).toBe("/challenges");
    expect(routeForUrl("/me/feed")).toBe("/friends");
    expect(routeForUrl("/me/wrapped/2026")).toBe("/wrapped");
  });
});
