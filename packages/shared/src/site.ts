import { z } from "zod";
import { emailSchema } from "./validation";

/** Public pages: the contact form. */
export const CONTACT_TOPICS = ["general", "help", "billing", "submission", "copyright", "privacy", "press"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export const CONTACT_TOPIC_LABEL: Record<ContactTopic, string> = {
  general: "Something else",
  help: "Help using Folio",
  billing: "Billing and Premium",
  submission: "A book I submitted",
  copyright: "Copyright or a book that shouldn't be here",
  privacy: "Privacy and my data",
  press: "Press and partnerships",
};

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Tell us your name.").max(80, "Keep your name under 80 characters."),
  email: emailSchema,
  topic: z.enum(CONTACT_TOPICS, { message: "Choose a topic." }),
  message: z.string().trim().min(10, "Write at least a sentence so we can help.").max(5000, "Keep it under 5,000 characters."),
  /** A field people can't see. Bots fill it in; the message is then dropped quietly. */
  website: z.string().max(200).optional(),
});
export type ContactInput = z.infer<typeof contactSchema>;

/**
 * What error monitoring (Sentry) may collect: nothing about the person. No user fields, cookies,
 * headers, request or response bodies, or query strings; just the error, its stack and our own tags.
 */
export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
} as const;
