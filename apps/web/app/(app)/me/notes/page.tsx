import type { Metadata } from "next";
import type { Bookmark, Highlight, WithBook } from "../../../lib/library";
import { apiGet, requireMe } from "../../../lib/server";
import { Notes } from "./Notes";

export const metadata: Metadata = { title: "Notes", robots: { index: false } };

export default async function NotesPage() {
  await requireMe("/me/notes");
  const [hl, bm] = await Promise.all([
    apiGet<{ highlights: (Highlight & WithBook)[] }>("/me/highlights"),
    apiGet<{ bookmarks: (Bookmark & WithBook)[] }>("/me/bookmarks"),
  ]);
  return (
    <div>
      <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em]">
        <span className="block text-white">Notes.</span>
        <span className="block text-[#a9a9a9]">Every highlight, note and bookmark.</span>
      </h1>
      <Notes highlights={hl.data?.highlights ?? []} bookmarks={bm.data?.bookmarks ?? []} />
    </div>
  );
}
