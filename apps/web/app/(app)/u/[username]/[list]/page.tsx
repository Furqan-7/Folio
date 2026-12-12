import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PersonRow } from "../../../../components/people/PersonRow";
import { SectionHeading } from "../../../../components/site/ui";
import { apiGet } from "../../../../lib/server";
import type { PersonCard } from "../../../../lib/types";

export const metadata: Metadata = { robots: { index: false } };

export default async function FollowList({ params }: { params: Promise<{ username: string; list: string }> }) {
  const { username, list } = await params;
  if (list !== "followers" && list !== "following") notFound();
  const { data } = await apiGet<{ people: PersonCard[] }>(`/users/${encodeURIComponent(username)}/${list}`);
  if (!data) notFound();
  return (
    <div className="max-w-[640px]">
      <Link href={`/u/${username}`} className="font-mono text-[11px] text-[#666] hover:text-white">
        ← @{username}
      </Link>
      <div className="mt-4">
        <SectionHeading as="h1" title={list === "followers" ? "Followers." : "Following."} sub={`@${username}`} />
      </div>
      {data.people.length ? (
        <ul className="mt-10 divide-y divide-[#191919] border-y border-[#191919]">
          {data.people.map((p) => (
            <PersonRow key={p.username ?? p.name} person={p} />
          ))}
        </ul>
      ) : (
        <p className="mt-10 text-[13px] text-[#8a8a8a]">{list === "followers" ? "No followers with public profiles yet." : "Not following anyone with a public profile yet."}</p>
      )}
      <p className="mt-6 font-mono text-[10.5px] text-[#555]">Only readers with public profiles are listed.</p>
    </div>
  );
}
