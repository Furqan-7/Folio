import Link from "next/link";
import { Mark, Wordmark } from "../brand/Marks";
import { btn, container } from "../ui";
import { CookieSettingsLink } from "../../analytics/Consent";
import { FOOTER_COLUMNS, LEGAL_LINKS } from "./shared";

export function Footer({ children }: { children?: React.ReactNode }) {
  return (
    <footer className="mt-[120px]">
      <div className={container}>
        <div className="grid gap-12 border-t border-[#191919] pt-14 md:grid-cols-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
          <div className="md:col-span-3 lg:col-span-1">
            <Link href="/" className="flex items-center gap-[9px]" aria-label="Folio home">
              <Mark size={26} />
              <Wordmark />
            </Link>
            <p className="mt-4 max-w-[260px] text-[13px] leading-5 text-[#8a8a8a]">
              A library of public domain books to read, listen to and come back to every day.
            </p>
          </div>
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="text-[13px] font-medium tracking-[-0.01em] text-white">{col.title}</p>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={btn.footer}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-col gap-4 border-t border-[#191919] py-6 text-[12px] text-[#5f5f5f] md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} Folio · Only books we have the right to share.</p>
          <ul className="flex gap-5">
            {LEGAL_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="transition-colors hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
            <CookieSettingsLink asListItem className="transition-colors hover:text-white" />
          </ul>
        </div>
      </div>
      {children}
    </footer>
  );
}
