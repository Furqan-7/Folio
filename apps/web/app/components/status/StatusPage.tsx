import type { ReactNode } from "react";
import { Wordmark as BigWord } from "../site/objects/Wordmark";
import { Mark, Wordmark } from "../site/brand/Marks";
import { container } from "../site/ui";

/** Shared look for 404, error and maintenance: the brand, a two-tone message, and the dotted giant word. */
export function StatusPage({ word, title, sub, children }: { word: string; title: string; sub: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <header className={`${container} flex h-[62px] w-full items-center`}>
        <a href="/" className="flex items-center gap-[9px]" aria-label="Folio home">
          <Mark size={26} />
          <Wordmark />
        </a>
      </header>
      <main className={`${container} flex w-full flex-1 flex-col justify-center py-16`}>
        <h1 className="text-[44px] font-medium leading-[48px] tracking-[-0.05em] md:text-[52px] md:leading-[56px]">
          <span className="block text-white">{title}</span>
          <span className="block text-[#a9a9a9]">{sub}</span>
        </h1>
        {children && <div className="mt-8">{children}</div>}
      </main>
      <div aria-hidden className={`${container} w-full overflow-hidden`}>
        <div className="translate-y-[9%]">
          <BigWord word={word} p={1} />
        </div>
      </div>
    </div>
  );
}
