"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/library", label: "Library", match: ["/library", "/books", "/authors", "/genres", "/collections", "/search"] },
  { href: "/me/books", label: "My books", match: ["/me/books"] },
  { href: "/me/notes", label: "Notes", match: ["/me/notes"] },
  { href: "/me/profile", label: "Progress", match: ["/me/profile"] },
  { href: "/me/feed", label: "Friends", match: ["/me/feed", "/people", "/u", "/clubs", "/challenges"] },
];

export function AppNav({ signedIn, className = "" }: { signedIn: boolean; className?: string }) {
  const path = usePathname();
  const links = signedIn ? LINKS : LINKS.slice(0, 1);
  return (
    <nav aria-label="Main" className={`flex items-center gap-[22px] ${className}`}>
      {links.map((l) => {
        const on = l.match.some((m) => path === m || path.startsWith(`${m}/`));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? "page" : undefined}
            className={`whitespace-nowrap text-[13px] font-medium tracking-[-0.01em] transition-colors ${on ? "text-white" : "text-[#8a8a8a] hover:text-white"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
