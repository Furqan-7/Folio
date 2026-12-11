export const SORTS = [
  { value: "", label: "Most read" },
  { value: "newest", label: "Newest in Folio" },
  { value: "rating", label: "Highest rated" },
  { value: "title", label: "Title A–Z" },
  { value: "shortest", label: "Shortest" },
  { value: "longest", label: "Longest" },
];
export const LENGTHS = [
  { value: "", label: "Any length" },
  { value: "short", label: "Under 3 hours" },
  { value: "medium", label: "3 to 8 hours" },
  { value: "long", label: "Over 8 hours" },
];

export type Search = { q?: string; genre?: string; length?: string; sort?: string; page?: string };

export function queryString(q: Search, extra: Record<string, string | undefined> = {}) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...q, ...extra })) if (v) p.set(k, v);
  return p.toString();
}

