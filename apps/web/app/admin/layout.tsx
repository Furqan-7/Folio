import type { Metadata } from "next";
import Link from "next/link";
import { Mark, Wordmark } from "../components/site/brand/Marks";
import { requireAdmin } from "../lib/server";
import { SignOutButton } from "../(app)/SignOut";
import { AdminNav } from "./AdminNav";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · Folio" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin("/admin");
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="border-b border-[#191919] lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
        <div className="flex h-[62px] items-center gap-3 px-6">
          <Link href="/" className="flex items-center gap-[9px]" aria-label="Folio home">
            <Mark size={24} />
            <Wordmark />
          </Link>
          <span className="rounded-full border border-[#333] px-2 py-[1px] font-mono text-[10px] text-[#8a8a8a]">admin</span>
        </div>
        <AdminNav />
        <div className="hidden px-6 py-6 lg:absolute lg:bottom-0 lg:block">
          <p className="truncate text-[12px] text-[#8a8a8a]">{me.email}</p>
          <div className="mt-3">
            <SignOutButton />
          </div>
        </div>
      </aside>
      <main className="min-w-0 px-6 py-12 lg:px-12">{children}</main>
    </div>
  );
}
