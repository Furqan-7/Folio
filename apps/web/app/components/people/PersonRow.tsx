import Link from "next/link";
import type { PersonCard } from "../../lib/types";
import { Avatar } from "./Avatar";

export function PersonRow({ person, aside }: { person: PersonCard; aside?: React.ReactNode }) {
  const body = (
    <>
      <Avatar name={person.name} url={person.avatarUrl} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] text-[#e8e8e8]">{person.name}</span>
        <span className="block truncate font-mono text-[11px] text-[#666]">
          {person.username ? `@${person.username}` : "Private profile"}
          {person.bio ? <span className="ml-2 font-sans text-[12px] text-[#8a8a8a]">{person.bio}</span> : null}
        </span>
      </span>
    </>
  );
  return (
    <li className="flex items-center gap-3 py-3">
      {person.username ? (
        <Link href={`/u/${person.username}`} className="flex min-w-0 flex-1 items-center gap-3 hover:[&_span]:text-white">
          {body}
        </Link>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-3">{body}</span>
      )}
      {aside}
    </li>
  );
}
