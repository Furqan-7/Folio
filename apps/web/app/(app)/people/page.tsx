import type { Metadata } from "next";
import { PersonRow } from "../../components/people/PersonRow";
import { inputClass } from "../../components/forms/styles";
import { btn, SectionHeading } from "../../components/site/ui";
import { apiGet, requireMe } from "../../lib/server";
import type { PersonCard } from "../../lib/types";

export const metadata: Metadata = { title: "Find readers", robots: { index: false } };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireMe("/people");
  const q = ((await searchParams).q ?? "").trim().slice(0, 60);
  const { data } = q.length >= 2 ? await apiGet<{ people: PersonCard[] }>(`/people?q=${encodeURIComponent(q)}`) : { data: { people: [] } };
  const people = data?.people ?? [];
  return (
    <div className="max-w-[640px]">
      <SectionHeading as="h1" title="Find readers." sub="Follow friends to see what they read." />
      <form action="/people" className="mt-10 flex gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Name or username" aria-label="Name or username" className={inputClass} minLength={2} />
        <button type="submit" className={btn.secondary}>
          Search
        </button>
      </form>
      {q.length >= 2 &&
        (people.length ? (
          <ul className="mt-8 divide-y divide-[#191919] border-y border-[#191919]">
            {people.map((p) => (
              <PersonRow key={p.username ?? p.name} person={p} />
            ))}
          </ul>
        ) : (
          <p className="mt-8 text-[13px] text-[#8a8a8a]">No public profiles match “{q}”.</p>
        ))}
      <p className="mt-8 text-[12px] leading-5 text-[#666]">
        Only readers who made their profile public can be found.{" "}
        {!me.isProfilePublic && "Yours is private, so friends can't find you yet. Change that in settings."}
      </p>
    </div>
  );
}
