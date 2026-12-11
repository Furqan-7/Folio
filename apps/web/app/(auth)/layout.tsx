import Link from "next/link";
import { Mark, Wordmark } from "../components/site/brand/Marks";
import { STAGE_BG } from "../components/site/deepdive/Mockups";
import { Bookplate, DateStamp } from "../components/site/objects/Bookplate";

/** Account pages: the form on the left, the landing page's bookplate on a dotted stage at right. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-h-screen flex-col px-6 sm:px-10">
        <header className="flex h-[62px] items-center justify-between">
          <Link href="/" className="flex items-center gap-[9px]" aria-label="Folio home">
            <Mark size={26} />
            <Wordmark />
          </Link>
          <Link href="/" className="text-[12.5px] text-[#8a8a8a] transition-colors hover:text-white">
            Back to home
          </Link>
        </header>
        <main className="flex flex-1 items-center justify-center py-14">
          <div className="w-full max-w-[380px]">{children}</div>
        </main>
        <footer className="flex flex-wrap gap-x-5 gap-y-2 py-6 text-[12px] text-[#5f5f5f]">
          <Link href="/legal/terms" className="hover:text-white">
            Terms
          </Link>
          <Link href="/legal/privacy" className="hover:text-white">
            Privacy
          </Link>
          <Link href="/legal/cookies" className="hover:text-white">
            Cookies
          </Link>
        </footer>
      </div>
      <aside
        aria-hidden
        className="sticky top-0 hidden h-screen items-center justify-center border-l border-[#191919] lg:flex"
        style={{ backgroundImage: STAGE_BG, backgroundSize: "100% 100%, 8px 8px" }}
      >
        <div className="relative aspect-[460/440] w-[min(460px,70%)]">
          <Bookplate className="absolute left-[14%] top-[3%] w-[60%]" style={{ transform: "rotate(-4deg)" }} />
          <DateStamp className="absolute left-[54%] top-[50%] w-[38%] opacity-90" style={{ rotate: "-14deg" }} />
        </div>
        <p className="absolute bottom-8 left-0 right-0 text-center font-mono text-[11px] text-[#555]">
          Every reader starts on day one.
        </p>
      </aside>
    </div>
  );
}
