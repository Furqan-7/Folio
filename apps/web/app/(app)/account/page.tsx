import type { Metadata } from "next";
import Link from "next/link";
import { FormAlert } from "../../components/forms/Fields";
import { ButtonLink, Pill, SectionHeading } from "../../components/site/ui";
import { requireMe } from "../../lib/server";
import { ResendLink } from "../../(auth)/verify-email/VerifyEmail";
import { SignOutButton } from "../SignOut";
import { Avatar } from "../../components/people/Avatar";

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
      label: "Profile",
      value: me.username ? (
        <span className="flex flex-wrap items-center gap-2">
          <Link href={`/u/${me.username}`} className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
            @{me.username}
          </Link>
          <Pill state={me.isProfilePublic ? "active" : "off"}>{me.isProfilePublic ? "public" : "private"}</Pill>
        </span>
      ) : (
        <Link href="/settings#profile" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
          Choose a username
        </Link>
      ),
    },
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
    {
      label: "Plan",
      value: (
        <Link href="/billing" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
          {me.plan === "premium" ? "Premium" : "Free"}
        </Link>
      ),
    },
    { label: "Member since", value: new Date(me.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) },
  ];

  return (
    <div className="max-w-[680px]">
      <div className="flex items-center gap-5">
        <Avatar name={me.name} url={me.avatarUrl} size={64} />
        <SectionHeading as="h1" title={`Hi, ${me.name.split(" ")[0]}.`} sub="Your account." />
      </div>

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

      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/me/profile" variant="secondary">
          Your progress
        </ButtonLink>
        <ButtonLink href="/settings" variant="secondary">
          Settings
        </ButtonLink>
        <ButtonLink href="/me/notifications" variant="secondary">
          Notifications
        </ButtonLink>
        <ButtonLink href="/people" variant="secondary">
          Find readers
        </ButtonLink>
        <ButtonLink href="/submissions" variant="secondary">
          Your submissions
        </ButtonLink>
      </div>

      <section className="mt-14">
        <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Devices</h2>
        <p className="mt-1.5 text-[13px] leading-5 text-[#8a8a8a]">Lost a phone or used a shared computer? Sign out everywhere at once.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <SignOutButton />
          <SignOutButton everywhere />
        </div>
      </section>
    </div>
  );
}
