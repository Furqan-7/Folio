import { CellGrid, ButtonLink } from "../components/site/ui";
import { apiGet } from "../lib/server";
import type { Overview } from "./types";
import { PageHead, Stat } from "./ui";

export default async function AdminOverview() {
  const { data } = await apiGet<Overview>("/admin/overview");
  if (!data) return <PageHead title="Overview" sub="The API didn't answer. Is it running?" />;
  const b = data.books;
  const i = data.imports;
  return (
    <>
      <PageHead
        title="Overview"
        sub="Live counts from the database."
        actions={
          <ButtonLink href="/admin/imports" variant="primary">
            Import a book
          </ButtonLink>
        }
      />
      <h2 className="mb-1 font-mono text-[11px] text-[#666]">Books</h2>
      <CellGrid
        cols={4}
        cells={[
          <Stat key="p" label="Published" value={b.published ?? 0} href="/admin/books?status=published" />,
          <Stat key="d" label="Drafts" value={b.draft ?? 0} href="/admin/books?status=draft" />,
          <Stat key="u" label="Unpublished" value={b.unpublished ?? 0} href="/admin/books?status=unpublished" />,
          <Stat key="t" label="Taken down" value={b.taken_down ?? 0} href="/admin/books?status=taken_down" />,
        ]}
      />
      <h2 className="mb-1 mt-12 font-mono text-[11px] text-[#666]">Imports</h2>
      <CellGrid
        cols={4}
        cells={[
          <Stat key="q" label="Queued" value={i.queued ?? 0} href="/admin/imports" />,
          <Stat key="r" label="Running" value={i.running ?? 0} href="/admin/imports" />,
          <Stat key="d" label="Done" value={i.done ?? 0} href="/admin/imports" />,
          <Stat key="f" label="Failed" value={i.failed ?? 0} href="/admin/imports" />,
        ]}
      />
      <h2 className="mb-1 mt-12 font-mono text-[11px] text-[#666]">People</h2>
      <CellGrid cols={4} cells={[<Stat key="u" label="Accounts" value={data.users} />]} />
    </>
  );
}
