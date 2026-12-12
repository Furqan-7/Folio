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
});
