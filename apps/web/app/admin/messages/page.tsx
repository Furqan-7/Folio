import { CONTACT_TOPIC_LABEL, type ContactTopic } from "@folio/shared";
import Link from "next/link";
import { apiGet } from "../../lib/server";
import { PageHead, when } from "../ui";
import { MessageActions } from "./MessageActions";

export const metadata = { title: "Messages" };

interface Message {
  id: string;
  name: string;
  email: string;
  topic: ContactTopic;
  message: string;
  handledAt: string | null;
  createdAt: string;
  user: { id: string; username: string | null; name: string } | null;
}

const TABS = [
  ["open", "To answer"],
  ["handled", "Answered"],
] as const;

export default async function AdminMessages({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "open" } = await searchParams;
  const tab = TABS.some(([k]) => k === status) ? (status as "open" | "handled") : "open";
  const { data } = await apiGet<{ messages: Message[]; counts: Record<string, number> }>(`/admin/messages?status=${tab}`);
  const rows = data?.messages ?? [];
  return (
    <>
      <PageHead title="Messages" sub="From the contact form. Reply by email, then mark the message answered." />
      <nav aria-label="Filter" className="mb-6 flex flex-wrap gap-1">
        {TABS.map(([k, label]) => (
          <Link
            key={k}
            href={`/admin/messages?status=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={`rounded-[7px] px-3 py-1.5 text-[12.5px] ${tab === k ? "bg-[#1d1d1d] text-white" : "text-[#8a8a8a] hover:text-white"}`}
          >
            {label} <span className="font-mono text-[10.5px] text-[#666]">{data?.counts[k] ?? 0}</span>
          </Link>
        ))}
      </nav>
      {!data ? (
        <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>
      ) : rows.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-10 text-center text-[13px] text-[#8a8a8a]">
          {tab === "open" ? "Nothing waiting for a reply." : "No answered messages yet."}
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((m) => (
            <li key={m.id} className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
              <p className="font-mono text-[10.5px] text-[#666]">
                {CONTACT_TOPIC_LABEL[m.topic] ?? m.topic} · {when(m.createdAt)}
              </p>
              <p className="mt-1.5 text-[14px] text-white">
                {m.name} <span className="text-[#8a8a8a]">&lt;{m.email}&gt;</span>
              </p>
              <p className="mt-1 text-[12px] text-[#8a8a8a]">
                {m.user ? (
                  <>
                    Signed in as {m.user.name}
                    {m.user.username ? (
                      <>
                        {" "}
                        (
                        <Link href={`/u/${m.user.username}`} className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
                          @{m.user.username}
                        </Link>
                        )
                      </>
                    ) : null}
                  </>
                ) : (
                  "Not signed in"
                )}
              </p>
              <p className="mt-3 whitespace-pre-line text-[13px] leading-5 text-[#d6d6d6]">{m.message}</p>
              <div className="mt-4 border-t border-[#1f1f1f] pt-4">
                <MessageActions id={m.id} email={m.email} topic={CONTACT_TOPIC_LABEL[m.topic] ?? m.topic} handledAt={m.handledAt} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
