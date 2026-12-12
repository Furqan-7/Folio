"use client";
import { CONTACT_TOPIC_LABEL, CONTACT_TOPICS, type ContactTopic } from "@folio/shared";
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Field, FormAlert, SubmitButton } from "../components/forms/Fields";
import { inputBase, inputClass } from "../components/forms/styles";
import { api } from "../lib/client";

const link = "text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white";

/** Where a topic is better handled by another page, say so above the message box. */
const TOPIC_HINT: Partial<Record<ContactTopic, React.ReactNode>> = {
  copyright: (
    <>
      To have a book taken down quickly, use the{" "}
      <Link href="/report" className={link}>
        report form
      </Link>{" "}
      on that book. Rights holders can also read the{" "}
      <Link href="/legal/copyright" className={link}>
        takedown policy
      </Link>
      .
    </>
  ),
  submission: (
    <>
      Include the book&rsquo;s title. You can follow every check on{" "}
      <Link href="/submissions" className={link}>
        your submissions
      </Link>
      .
    </>
  ),
  help: (
    <>
      The{" "}
      <Link href="/help" className={link}>
        help center
      </Link>{" "}
      may already have the answer.
    </>
  ),
  privacy: (
    <>
      You can download or delete your data yourself in{" "}
      <Link href="/settings#privacy" className={link}>
        Settings
      </Link>
      .
    </>
  ),
};

export function ContactForm({ topic: initialTopic, name, email }: { topic: ContactTopic; name: string; email: string }) {
  const topicId = useId();
  const messageId = useId();
  const [topic, setTopic] = useState<ContactTopic>(initialTopic);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const body = {
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? ""),
      topic,
      message: String(data.get("message") ?? ""),
      website: String(data.get("website") ?? "") || undefined,
    };
    setBusy(true);
    setError(null);
    setFields({});
    const res = await api("/contact", { body });
    setBusy(false);
    if (!res.ok) {
      setFields(res.fields ?? {});
      return setError(res.status === 429 ? "That's a lot of messages in a short time. Try again in a few minutes." : res.error);
    }
    setSentTo(body.email.trim().toLowerCase());
  }

  if (sentTo) {
    return (
      <div className="rounded-[10px] border border-[#232323] bg-[#141414] p-6" role="status">
        <p className="text-[15px] font-medium tracking-[-0.01em] text-white">Thanks, your message is with us.</p>
        <p className="mt-2 text-[13px] leading-5 text-[#8a8a8a]">A person on the Folio team will read it and reply to {sentTo}.</p>
        <button type="button" onClick={() => setSentTo(null)} className="mt-4 text-[13px] text-[#d6d6d6] underline decoration-[#444] underline-offset-[3px] hover:text-white">
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Your name" name="name" autoComplete="name" defaultValue={name} maxLength={80} error={fields.name} />
        <Field label="Email to reply to" name="email" type="email" autoComplete="email" defaultValue={email} error={fields.email} />
      </div>
      <div>
        <label htmlFor={topicId} className="mb-2 block text-[12.5px] font-medium tracking-[-0.01em] text-[#d6d6d6]">
          What it&rsquo;s about
        </label>
        <select id={topicId} value={topic} onChange={(e) => setTopic(e.target.value as ContactTopic)} className={inputClass} aria-invalid={fields.topic ? true : undefined}>
          {CONTACT_TOPICS.map((t) => (
            <option key={t} value={t}>
              {CONTACT_TOPIC_LABEL[t]}
            </option>
          ))}
        </select>
        {TOPIC_HINT[topic] && <p className="mt-2 text-[12.5px] leading-5 text-[#8a8a8a]">{TOPIC_HINT[topic]}</p>}
      </div>
      <div>
        <label htmlFor={messageId} className="mb-2 block text-[12.5px] font-medium tracking-[-0.01em] text-[#d6d6d6]">
          Message
        </label>
        <textarea
          id={messageId}
          name="message"
          rows={7}
          maxLength={5000}
          aria-invalid={fields.message ? true : undefined}
          className={`w-full py-2.5 leading-[21px] ${inputBase}`}
          placeholder={topic === "billing" ? "What happened, and roughly when. Don't include card numbers." : "How can we help?"}
        />
        {fields.message && <p className="mt-2 font-mono text-[11px] text-[#d58a8a]">{fields.message}</p>}
      </div>
      {/* Hidden from people; bots that fill in every field give themselves away. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error && <FormAlert>{error}</FormAlert>}
      <div className="max-w-[220px]">
        <SubmitButton busy={busy}>Send message</SubmitButton>
      </div>
    </form>
  );
}
