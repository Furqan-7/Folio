import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ message: "Enter a valid email address." }));

export const passwordSchema = z
  .string()
  .min(8, { message: "Use at least 8 characters." })
  .max(200, { message: "Use at most 200 characters." });

export const signUpSchema = z.object({
  name: z.string().trim().min(1, { message: "Enter your name." }).max(80),
  email: emailSchema,
  password: passwordSchema,
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { message: "Enter your password." }).max(200),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

export const verifyEmailSchema = z.object({ token: z.string().min(20).max(200) });

const year = z.number().int().min(-3000).max(2100);

/** An admin asks the worker to import a book. */
export const importRequestSchema = z.discriminatedUnion("source", [
  z.object({
    source: z.literal("standard_ebooks"),
    url: z
      .string()
      .trim()
      .regex(/^https:\/\/standardebooks\.org\/ebooks\/[a-z0-9_-]+(\/[a-z0-9_-]+)+\/?$/, {
        message: "Paste a book page URL, like https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice",
      }),
  }),
  z.object({
    source: z.literal("gutenberg"),
    id: z.coerce.number().int().positive().max(10_000_000),
  }),
]);
export type ImportRequest = z.infer<typeof importRequestSchema>;

export const BOOK_STATUSES = ["draft", "published", "unpublished", "taken_down"] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

/** Fields an admin may edit on a book. */
export const bookUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    subtitle: z.string().trim().max(300).nullable(),
    description: z.string().trim().max(5000).nullable(),
    language: z.string().trim().min(2).max(12),
    genreIds: z.array(z.number().int().positive()).max(10),
    publicationYear: year.nullable(),
    translatorName: z.string().trim().max(200).nullable(),
    translatorDeathYear: year.nullable(),
    rightsNotes: z.string().trim().max(2000).nullable(),
  })
  .partial();
export type BookUpdate = z.infer<typeof bookUpdateSchema>;

export const authorUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    bio: z.string().trim().max(5000).nullable(),
    birthYear: year.nullable(),
    deathYear: year.nullable(),
  })
  .partial();
export type AuthorUpdate = z.infer<typeof authorUpdateSchema>;

/** Turns a zod error into { field: message } for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
