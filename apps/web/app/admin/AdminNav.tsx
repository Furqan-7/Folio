"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/books", label: "Books" },
  { href: "/admin/imports", label: "Imports" },
  { href: "/admin/audio", label: "Audio" },
  { href: "/admin/review", label: "Review" },
  { href: "/admin/submissions", label: "Submissions" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/messages", label: "Messages" },
  { href: "/admin/analytics", label: "Analytics" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto px-4 pb-3 lg:flex-col lg:pb-0 lg:pt-4">
      {LINKS.map((l) => {
        const active = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-[7px] px-3 py-2 text-[13px] font-medium tracking-[-0.01em] transition-colors ${
              active ? "bg-[#1d1d1d] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "text-[#8a8a8a] hover:text-white"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
