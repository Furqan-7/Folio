import type { Fetcher } from "./fetch";

/**
 * Looks up an author's birth and death years in Open Library when the source does not give them.
 * Only trusted when exactly one well-known author matches the name, so a guess never decides rights:
 * the admin sees where the year came from and can correct it.
 */
export async function lookupAuthorYears(
  fetcher: Fetcher,
  name: string,
): Promise<{ birthYear: number | null; deathYear: number | null } | null> {
  const url = `https://openlibrary.org/search/authors.json?q=${encodeURIComponent(name)}&limit=5`;
  const body = JSON.parse((await fetcher(url, { accept: "application/json" })).toString("utf8")) as {
    docs?: { name?: string; birth_date?: string; death_date?: string; work_count?: number }[];
  };
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  const matches = (body.docs ?? []).filter((d) => d.name && norm(d.name) === norm(name) && d.death_date);
  const best = matches.sort((a, b) => (b.work_count ?? 0) - (a.work_count ?? 0))[0];
  if (!best) return null;
  // Two different people with the same name and different death years: don't guess.
  const years = new Set(matches.map((m) => m.death_date?.match(/\d{4}/)?.[0]));
  if (years.size > 1 && (matches[1]?.work_count ?? 0) > (best.work_count ?? 0) / 10) return null;
  const y = (s?: string) => (s?.match(/\d{3,4}(?!.*\d{3,4})/)?.[0] ? Number(s.match(/\d{3,4}(?!.*\d{3,4})/)![0]) : null);
  return { birthYear: y(best.birth_date), deathYear: y(best.death_date) };
}
