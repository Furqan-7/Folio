import Link from "next/link";
import { Mark, Wordmark } from "../components/site/brand/Marks";
import { btn } from "../components/site/ui";
import { getMe } from "../lib/server";
import { SignOutButton } from "./SignOut";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <div className="min-h-screen">
      <header className="border-b border-[#191919]">
        <div className="mx-auto flex h-[62px] max-w-[1144px] items-center justify-between px-6 lg:px-0">
          <Link href="/" className="flex items-center gap-[9px]" aria-label="Folio home">
            <Mark size={26} />
            <Wordmark />
          </Link>
          <div className="flex items-center gap-[14px]">
            {me?.role === "admin" && (
              <Link href="/admin" className={btn.text}>
                Admin
              </Link>
            )}
            {me ? <SignOutButton /> : <Link href="/signin" className={btn.secondary}>Sign in</Link>}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1144px] px-6 py-16 lg:px-0">{children}</main>
    </div>
  );
}
