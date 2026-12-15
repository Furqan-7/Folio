/** Shared bits for drawing books spine-out: a stable pick of size and cloth per book. */

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Cloth for plain spines, taken only from the site's grey ladder (docs/design.md, Colour): near-black
 * cards, controls and muted borders, the silver button, the quiet greys and the paper of light objects.
 * No accent colour.
 */
export const CLOTHS = [
  { bg: "#141414", ink: "#bcbcbc", rule: "#303030" },
  { bg: "#1d1d1d", ink: "#e8e8e8", rule: "#3a3a3a" },
  { bg: "#232323", ink: "#a9a9a9", rule: "#3a3a3a" },
  { bg: "#2a2a2a", ink: "#ededed", rule: "#444" },
  { bg: "#333", ink: "#e8e8e8", rule: "#555" },
  { bg: "#5a5a5e", ink: "#ffffff", rule: "#78787c" },
  { bg: "#8a8a8a", ink: "#141414", rule: "#666" },
  { bg: "#a9a9a9", ink: "#141414", rule: "#7a7a7a" },
  { bg: "#d2d2d2", ink: "#161616", rule: "#a8a8a8" },
  { bg: "#ecebe6", ink: "#1b1b1a", rule: "#bcbcbc" },
] as const;
