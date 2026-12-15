/** Shared bits for drawing books spine-out: a stable pick of colour, icon and size per book. */

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Cloth colours for typographic spines, each with an ink that reads on it. */
export const CLOTHS = [
  { bg: "#151515", ink: "#e9e3d3", rule: "rgba(233,227,211,0.35)" },
  { bg: "#5b8fc9", ink: "#f4f7fb", rule: "rgba(255,255,255,0.45)" },
  { bg: "#ebe5d4", ink: "#2b2a26", rule: "rgba(43,42,38,0.3)" },
  { bg: "#4a2b78", ink: "#e9c86b", rule: "rgba(233,200,107,0.45)" },
  { bg: "#b4262f", ink: "#f6ece2", rule: "rgba(246,236,226,0.45)" },
  { bg: "#d2601e", ink: "#fbf1e6", rule: "rgba(251,241,230,0.45)" },
  { bg: "#2b2b2b", ink: "#f0f0f0", rule: "rgba(255,255,255,0.3)" },
  { bg: "#e3a630", ink: "#2a2112", rule: "rgba(42,33,18,0.35)" },
  { bg: "#8fa68d", ink: "#f4f6ef", rule: "rgba(255,255,255,0.45)" },
  { bg: "#0f4c8a", ink: "#e9c86b", rule: "rgba(233,200,107,0.45)" },
  { bg: "#a8bccb", ink: "#1f2a33", rule: "rgba(31,42,51,0.3)" },
  { bg: "#1f5a3a", ink: "#efe7cf", rule: "rgba(239,231,207,0.4)" },
] as const;

const ICONS = ["sparkle", "heart", "circle", "asterisk", "diamond", "moon", "spade", "crown", "house", "star"] as const;
type Icon = (typeof ICONS)[number];

export function iconFor(slug: string): Icon {
  return ICONS[hash(slug + "icon") % ICONS.length]!;
}

/** Small spine ornament, drawn in the spine's ink. */
export function SpineIcon({ name, className = "" }: { name: Icon; className?: string }) {
  const common = { width: 14, height: 14, viewBox: "0 0 16 16", className, "aria-hidden": true } as const;
  switch (name) {
    case "sparkle":
      return (
        <svg {...common}>
          <path d="M8 1.5 9.3 6.7 14.5 8 9.3 9.3 8 14.5 6.7 9.3 1.5 8 6.7 6.7Z" fill="currentColor" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common}>
          <path d="M8 13.5S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 7.5-6 7.5Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case "circle":
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="8" cy="8" r="3" fill="currentColor" />
        </svg>
      );
    case "asterisk":
      return (
        <svg {...common}>
          <path d="M8 2v12M2.8 5l10.4 6M2.8 11l10.4-6" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );
    case "diamond":
      return (
        <svg {...common}>
          <path d="M8 2 13 8 8 14 3 8Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case "moon":
      return (
        <svg {...common}>
          <path d="M10.5 2.5a5.5 5.5 0 1 0 3 9.6A6 6 0 0 1 10.5 2.5Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case "spade":
      return (
        <svg {...common}>
          <path d="M8 2C6 5 2.5 6.5 2.5 9.2a2.6 2.6 0 0 0 4.6 1.6L6.5 14h3l-.6-3.2a2.6 2.6 0 0 0 4.6-1.6C13.5 6.5 10 5 8 2Z" fill="currentColor" />
        </svg>
      );
    case "crown":
      return (
        <svg {...common}>
          <path d="M2.5 12.5h11M3 11l-.5-6 3 2.5L8 3l2.5 4.5 3-2.5-.5 6Z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case "house":
      return (
        <svg {...common}>
          <path d="M3 13.5V7l5-4 5 4v6.5Z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="m8 2 1.8 3.9 4.2.4-3.2 2.8 1 4.1L8 11l-3.8 2.2 1-4.1L2 6.3l4.2-.4Z" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
        </svg>
      );
  }
}
