import type { Metadata } from "next";
import { FormAlert } from "../../components/forms/Fields";
import { Pill, SectionHeading } from "../../components/site/ui";
import { requireMe } from "../../lib/server";
import { ResendLink } from "../../(auth)/verify-email/VerifyEmail";
import { SignOutButton } from "../SignOut";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

const NOTICES: Record<string, { text: string; tone: "ok" | "error" }> = {
  reset: { text: "Your password is changed, and every other device was signed out.", tone: "ok" },
  admin_only: { text: "That page is for Folio staff only.", tone: "error" },
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ reset?: string; error?: string }> }) {
  const me = await requireMe("/account");
  const q = await searchParams;
  const notice = q.reset ? NOTICES.reset : q.error ? NOTICES[q.error] : undefined;

  const rows: { label: string; value: React.ReactNode }[] = [
    { label: "Name", value: me.name },
    {
      label: "Email",
      value: (
        <span className="flex flex-wrap items-center gap-2">
          {me.email}
          <Pill state={me.emailVerified ? "active" : "off"}>{me.emailVerified ? "confirmed" : "not confirmed"}</Pill>
        </span>
      ),
    },
    { label: "Signs in with", value: me.hasPassword ? "Email and password" : "Google" },
    { label: "Plan", value: me.plan === "premium" ? "Premium" : "Free" },
    { label: "Member since", value: new Date(me.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) },
  ];

  return (
    <div className="max-w-[680px]">
      <SectionHeading as="h1" title={`Hi, ${me.name.split(" ")[0]}.`} sub="The library is on its way." lead="Reading, listening and streaks open in the next part of the build. Your account is ready for them." />

      <div className="mt-10 space-y-4">
        {notice && <FormAlert tone={notice.tone}>{notice.text}</FormAlert>}
        {!me.emailVerified && (
          <div className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
            <p className="text-[13.5px] text-white">Confirm your email</p>
            <p className="mt-1 text-[12.5px] leading-5 text-[#8a8a8a]">We sent a link to {me.email}. It lets us reach you about your account.</p>
            <div className="mt-4 max-w-[260px]">
              <ResendLink />
            </div>
          </div>
        )}
      </div>

      <dl className="mt-10 border-y border-[#191919]">
        {rows.map((r, i) => (
          <div key={r.label} className={`grid gap-1 py-4 sm:grid-cols-[180px_1fr] ${i ? "border-t border-[#191919]" : ""}`}>
            <dt className="font-mono text-[11px] leading-5 text-[#666]">{r.label}</dt>
            <dd className="text-[13.5px] leading-5 text-[#e8e8e8]">{r.value}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-14">
        <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Devices</h2>
        <p className="mt-1.5 text-[13px] leading-5 text-[#8a8a8a]">Lost a phone or used a shared computer? Sign out everywhere at once.</p>
        <div className="mt-4">
          <SignOutButton everywhere />
        </div>
      </section>
    </div>
  );
}
