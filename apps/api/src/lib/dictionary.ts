/** A dictionary entry, trimmed to what the reader shows. */
export interface DictionaryEntry {
  word: string;
  phonetic: string | null;
  meanings: { partOfSpeech: string; definitions: { definition: string; example: string | null }[] }[];
  /** Attribution the source asks for. */
  source: { name: string; url: string; license: string; licenseUrl: string };
}

export interface DictionaryProvider {
  name: string;
  /** null when the word isn't in the dictionary. Throws when the source can't be reached. */
  lookup(word: string): Promise<DictionaryEntry | null>;
}

interface FreeDictionaryEntry {
  word: string;
  phonetic?: string;
  phonetics?: { text?: string }[];
  meanings?: { partOfSpeech: string; definitions: { definition: string; example?: string }[] }[];
  sourceUrls?: string[];
}

/**
 * Free Dictionary API (dictionaryapi.dev). Its definitions come from Wiktionary, shared under
 * CC BY-SA, so every entry carries that attribution.
 */
export function freeDictionary(fetcher: typeof fetch = fetch): DictionaryProvider {
  return {
    name: "dictionaryapi.dev",
    async lookup(word) {
      const res = await fetcher(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Dictionary answered ${res.status}`);
      const data = (await res.json()) as FreeDictionaryEntry[];
      const first = data[0];
      if (!first) return null;
      const meanings = data
        .flatMap((e) => e.meanings ?? [])
        .slice(0, 4)
        .map((m) => ({
          partOfSpeech: m.partOfSpeech,
          definitions: m.definitions.slice(0, 3).map((d) => ({ definition: d.definition, example: d.example ?? null })),
        }));
      return {
        word: first.word,
        phonetic: first.phonetic ?? first.phonetics?.find((p) => p.text)?.text ?? null,
        meanings,
        source: {
          name: "Wiktionary, via the Free Dictionary API",
          url: first.sourceUrls?.[0] ?? `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}`,
          license: "CC BY-SA 3.0",
          licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
        },
      };
    },
  };
}
