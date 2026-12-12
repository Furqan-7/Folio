export interface ChallengeSummary {
  id: string;
  title: string;
  kind: "minutes" | "books";
  target: number;
  startsOn: string;
  endsOn: string;
  state?: "upcoming" | "running" | "ended";
  daysLeft?: number;
}

export function progressLabel(kind: "minutes" | "books", n: number) {
  if (kind === "books") return `${n} ${n === 1 ? "book" : "books"}`;
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const fmtDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
