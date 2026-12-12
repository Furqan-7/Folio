/**
 * Web paths (as notifications and the API give them) to the app's own screens. Pure, so tested.
 */
export function routeForUrl(url: string | null | undefined): string {
  if (!url) return "/";
  const path = url.replace(/^https?:\/\/[^/]+/, "").split("?")[0] ?? "/";
  const m = path.match(/^\/(read|books)\/([a-z0-9-]+)/i);
  if (m) return m[1] === "read" ? `/read/${m[2]}` : `/book/${m[2]}`;
  if (path.startsWith("/me/profile")) return "/profile";
  if (path.startsWith("/me/notifications")) return "/notifications";
  if (path.startsWith("/settings")) return "/settings";
  if (path.startsWith("/library") || path.startsWith("/genres")) return "/explore";
  if (path.startsWith("/me/books")) return "/library";
  return "/";
}
