import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ButtonLink, SectionHeading } from "../../../components/site/ui";
import { apiGet, requireMe } from "../../../lib/server";

export const metadata: Metadata = { title: "Wrapped", robots: { index: false } };

/** Sends the reader to their latest year with reading in it. */
export default async function WrappedIndex() {
  await requireMe("/me/wrapped");
  const { data } = await apiGet<{ years: number[]; current: number }>("/me/wrapped");
  if (data?.years.length) redirect(`/me/wrapped/${data.years[0]}`);
  return (
    <div className="max-w-[640px]">
      <SectionHeading as="h1" title="Wrapped." sub="Your year in books." lead="Read or listen to something and your year starts here." />
      <div className="mt-8">
        <ButtonLink href="/library" variant="primary">
          Find a book
        </ButtonLink>
      </div>
    </div>
  );
}
