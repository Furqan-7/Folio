import Link from "next/link";
import { Mark, Wordmark } from "../components/site/brand/Marks";
import { btn } from "../components/site/ui";
import { getMe } from "../lib/server";
import { AppNav } from "./AppNav";
import { HeaderHabit } from "../components/habit/HeaderHabit";
import { Avatar } from "../components/people/Avatar";
import { CookieSettingsLink } from "../components/analytics/Consent";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-[#191919] bg-[#0f0f0f]/90 backdrop-blur">
        <div className="mx-auto flex h-[62px] max-w-[1144px] items-center justify-between gap-6 px-6 lg:px-0">
          <div className="flex items-center gap-9">
            <Link href={me ? "/library" : "/"} className="flex items-center gap-[9px]" aria-label="Folio home">
              <Mark size={26} />
              <Wordmark />
            </Link>
            <AppNav signedIn={!!me} className="hidden md:flex" />
          </div>
          <div className="flex items-center gap-[14px]">
            <Link href="/search" className="flex size-[36px] items-center justify-center rounded-[7px] text-[#bcbcbc] hover:bg-[#1a1a1a] hover:text-white" aria-label="Search the library">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.4" />
                <path d="m10.6 10.6 3.4 3.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </Link>
            {me && <HeaderHabit />}
            {me?.role === "admin" && (
              <Link href="/admin" className={`${btn.text} hidden sm:block`}>
                Admin
              </Link>
            )}
            {me ? (
              <Link href="/account" className="rounded-full hover:opacity-90" aria-label="Your account">
                <Avatar name={me.name} url={me.avatarUrl} size={32} />
              </Link>
            ) : (
              <>
                <Link href="/signin" className={btn.secondary}>
                  Sign in
                </Link>
                <Link href="/signup" className={`${btn.silver} hidden sm:flex`}>
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
        <div className="border-t border-[#191919] md:hidden">
          <AppNav signedIn={!!me} className="mx-auto h-[44px] overflow-x-auto px-6" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1144px] flex-1 px-6 py-12 lg:px-0 lg:py-14">{children}</main>
      <footer className="border-t border-[#191919]">
        <div className="mx-auto flex max-w-[1144px] flex-wrap items-center justify-between gap-4 px-6 py-6 lg:px-0">
          <p className="font-mono text-[11px] text-[#555]">Every book on Folio is public domain or openly licensed.</p>
          <div className="flex gap-5">
            <Link href="/help" className={btn.footer}>
              Help
            </Link>
            <Link href="/contact" className={btn.footer}>
              Contact
            </Link>
            <Link href="/legal" className={btn.footer}>
              Legal
            </Link>
            <Link href="/report" className={btn.footer}>
              Report a book
            </Link>
            <CookieSettingsLink className={btn.footer} />
          </div>
        </div>
      </footer>
    </div>
  );
}
