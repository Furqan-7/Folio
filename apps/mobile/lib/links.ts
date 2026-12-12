/**
 * Web paths (as notifications and the API give them) to the app's own screens. Pure, so tested.
 */
export function routeForUrl(url: string | null | undefined): string {
  if (!url) return "/";
  const [path = "/", query = ""] = url.replace(/^https?:\/\/[^/]+/, "").split("?");
  const invite = new URLSearchParams(query).get("invite");
  const withInvite = (to: string) => (invite ? `${to}?invite=${encodeURIComponent(invite)}` : to);
  const m = path.match(/^\/(read|books)\/([a-z0-9-]+)/i);
  if (m) return m[1] === "read" ? `/read/${m[2]}` : `/book/${m[2]}`;
  const social = path.match(/^\/(u|clubs|challenges)\/([a-z0-9_-]+)/i);
  if (social) return social[1] === "u" ? `/u/${social[2]}` : withInvite(`/${social[1]}/${social[2]}`);
  if (path === "/clubs" || path === "/challenges" || path === "/people") return path;
  if (path.startsWith("/me/challenges")) return "/challenges";
  if (path.startsWith("/me/feed")) return "/friends";
  if (path.startsWith("/me/wrapped")) return "/wrapped";
  if (path.startsWith("/me/profile")) return "/profile";
  if (path.startsWith("/me/notifications")) return "/notifications";
  if (path.startsWith("/settings")) return "/settings";
  if (path.startsWith("/library") || path.startsWith("/genres")) return "/explore";
  if (path.startsWith("/me/books")) return "/library";
  return "/";
}
