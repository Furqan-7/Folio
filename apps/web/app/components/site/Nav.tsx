import Link from "next/link";
import { Mark, Wordmark } from "./brand/Marks";
import { btn } from "./ui";

export const NAV_LINKS = [
  { href: "/#product", label: "Product" },
  { href: "/#how", label: "How it works" },
  { href: "/#streaks", label: "Streaks" },
  { href: "/#library", label: "Library" },
  { href: "/#faq", label: "FAQ" },
];

export function Nav() {
  return (
    <header className="relative z-20">
      <div className="relative mx-auto flex h-[62px] max-w-[1144px] items-center justify-between px-6 lg:px-0">
        <Link href="/" className="flex items-center gap-[9px]" aria-label="Folio home">
          <Mark size={26} />
          <Wordmark />
        </Link>
        <nav aria-label="Sections" className="absolute left-[calc(50%-286px)] hidden gap-[26px] lg:flex">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} className={btn.text}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-[14px]">
          <a href="/#pricing" className={`${btn.text} hidden sm:block`}>
            Pricing
          </a>
          <Link href="/signin" className={btn.secondary}>
            Sign in
          </Link>
          <Link href="/signup" className={btn.silver}>
            Sign up
          </Link>
        </div>
      </div>
    </header>
  );
}
