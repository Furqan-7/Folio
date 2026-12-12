/**
 * Copyright rules the library follows. A book goes public only when it is public domain in BOTH
 * India and the US, or when it carries an open license we can follow.
 *
 * - India: copyright lasts for the author's lifetime plus 60 years, counted from the start of the
 *   year after the year of death. A work is public domain in year Y if every creator died in or
 *   before Y - 61 (in 2026: died 1965 or earlier).
 * - US: works published 95+ years ago are public domain. In year Y that is publication in or before
 *   Y - 96 (in 2026: published 1930 or earlier).
 *
 * Translators, illustrators and editors of a new edition hold their own copyright, so every creator
 * of the text being hosted counts, not just the original author.
 */

export type CheckStatus = "pass" | "fail" | "unknown";

export interface Creator {
  name: string;
  role: "author" | "translator" | "editor" | "illustrator";
  deathYear: number | null | undefined;
  /** True if the creator is still alive. Treated as protected everywhere. */
  living?: boolean;
}

export const OPEN_LICENSES = {
  "CC0-1.0": { name: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/", commercial: true },
  "CC-BY-4.0": { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/", commercial: true },
  "CC-BY-SA-4.0": { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/", commercial: true },
  "CC-BY-NC-4.0": { name: "CC BY-NC 4.0", url: "https://creativecommons.org/licenses/by-nc/4.0/", commercial: false },
  "CC-BY-NC-SA-4.0": { name: "CC BY-NC-SA 4.0", url: "https://creativecommons.org/licenses/by-nc-sa/4.0/", commercial: false },
} as const;
export type OpenLicenseId = keyof typeof OPEN_LICENSES;

/** License id for a book its author gave Folio permission to share, through a submission an admin approved. */
export const AUTHOR_GRANT = "author-grant";

export interface RightsInput {
  creators: Creator[];
  /** Year the text being hosted was first published (original, or the translation if translated). */
  publicationYear?: number | null;
  /**
   * The source vouches that the text is public domain in the US (Standard Ebooks only publishes
   * US public domain works; a Gutenberg record says "Public domain in the USA.").
   */
  sourceSaysUsPublicDomain?: boolean;
  /** An open license that covers the text itself. */
  openLicense?: OpenLicenseId | null;
  /** The living author gave permission (an approved submission). */
  authorGrant?: boolean;
  /** Defaults to the current year. */
  year?: number;
}

export interface RightsCheck {
  year: number;
  india: { status: CheckStatus; reason: string };
  us: { status: CheckStatus; reason: string };
  license: { status: CheckStatus; reason: string } | null;
  /** True when the book may go public. */
  publishable: boolean;
  summary: string;
}

export function usCutoffYear(year: number): number {
  return year - 96;
}

export function indiaLastDeathYear(year: number): number {
  return year - 61;
}

/** First year a creator who died in `deathYear` is public domain in India. */
export function indiaFreeFrom(deathYear: number): number {
  return deathYear + 61;
}

export function checkIndia(creators: Creator[], year: number): { status: CheckStatus; reason: string } {
  if (creators.length === 0) return { status: "unknown", reason: "No author is recorded." };
  const living = creators.find((c) => c.living);
  if (living) return { status: "fail", reason: `${living.name} (${living.role}) is living, so the text is protected.` };
  const missing = creators.filter((c) => c.deathYear == null);
  const last = indiaLastDeathYear(year);
  const late = creators
    .filter((c): c is Creator & { deathYear: number } => c.deathYear != null && c.deathYear > last)
    .sort((a, b) => b.deathYear - a.deathYear)[0];
  if (late) {
    return {
      status: "fail",
      reason: `${late.name} (${late.role}) died in ${late.deathYear}; protected in India until the end of ${late.deathYear + 60}.`,
    };
  }
  if (missing.length) {
    return {
      status: "unknown",
      reason: `Death year unknown for ${missing.map((c) => `${c.name} (${c.role})`).join(", ")}.`,
    };
  }
  const latest = Math.max(...creators.map((c) => c.deathYear as number));
  return { status: "pass", reason: `Every creator died by ${latest}, before the ${last} cutoff (life + 60 years).` };
}

export function checkUs(input: Pick<RightsInput, "publicationYear" | "sourceSaysUsPublicDomain">, year: number) {
  const cutoff = usCutoffYear(year);
  if (input.publicationYear != null && input.publicationYear <= cutoff) {
    return { status: "pass" as const, reason: `Published in ${input.publicationYear}, in or before ${cutoff}.` };
  }
  if (input.sourceSaysUsPublicDomain) {
    return { status: "pass" as const, reason: "The source records this text as public domain in the US." };
  }
  if (input.publicationYear != null) {
    return { status: "fail" as const, reason: `Published in ${input.publicationYear}, after ${cutoff}.` };
  }
  return { status: "unknown" as const, reason: "Publication year unknown." };
}

export function checkRights(input: RightsInput): RightsCheck {
  const year = input.year ?? new Date().getUTCFullYear();
  const india = checkIndia(input.creators, year);
  const us = checkUs(input, year);

  let license: RightsCheck["license"] = null;
  if (input.openLicense) {
    const l = OPEN_LICENSES[input.openLicense];
    license = l.commercial
      ? { status: "pass", reason: `Covered by ${l.name}. Credit the creators on the book page.` }
      : { status: "unknown", reason: `${l.name} forbids commercial use; an admin must confirm it is only served on the free plan.` };
  }

  if (input.authorGrant) {
    license = { status: "pass", reason: "The author gave Folio permission to share this book; an admin approved the submission." };
  }

  const publicDomain = india.status === "pass" && us.status === "pass";
  const publishable = publicDomain || license?.status === "pass";
  const summary = publishable
    ? publicDomain
      ? "Public domain in India and the US."
      : input.authorGrant
        ? "Shared with the author's permission."
        : "Open license."
    : [india.status !== "pass" ? `India: ${india.reason}` : null, us.status !== "pass" ? `US: ${us.reason}` : null]
        .filter(Boolean)
        .join(" ");

  return { year, india, us, license, publishable, summary };
}

/** The fields of a stored book and its author that decide its rights. */
export interface BookRightsFields {
  publicationYear: number | null;
  translatorName: string | null;
  translatorDeathYear: number | null;
  sourceSaysUsPublicDomain: boolean;
  license: string;
  /** Where the text came from. A CC0 dedication from a source like Standard Ebooks covers only their edition's changes, never the underlying text; from a submission it is the rights holder's own. */
  source?: string;
}

/** Re-runs the rights check for a stored book. Used by the importer and whenever an admin edits it. */
export function checkBookRights(
  book: BookRightsFields,
  author: { name: string; deathYear: number | null },
  year?: number,
): RightsCheck {
  const creators: Creator[] = [{ name: author.name, role: "author", deathYear: author.deathYear }];
  if (book.translatorName) creators.push({ name: book.translatorName, role: "translator", deathYear: book.translatorDeathYear });
  const ownCc0 = book.license === "CC0-1.0" && book.source === "submission";
  const openLicense = book.license in OPEN_LICENSES && (book.license !== "CC0-1.0" || ownCc0) ? (book.license as OpenLicenseId) : null;
  return checkRights({
    creators,
    publicationYear: book.publicationYear,
    sourceSaysUsPublicDomain: book.sourceSaysUsPublicDomain,
    openLicense,
    authorGrant: book.license === AUTHOR_GRANT,
    year,
  });
}
