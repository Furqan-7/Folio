import { CellGrid, ButtonLink } from "../components/site/ui";
import { apiGet } from "../lib/server";
import type { Overview } from "./types";
import { PageHead, Stat } from "./ui";

export default async function AdminOverview() {
  const [{ data }, subs, reps, msgs] = await Promise.all([
    apiGet<Overview>("/admin/overview"),
    apiGet<{ counts: Record<string, number> }>("/admin/submissions?status=in_review"),
    apiGet<{ counts: Record<string, number> }>("/admin/reports?status=open"),
    apiGet<{ counts: Record<string, number> }>("/admin/messages?status=open"),
  ]);
  const mc = msgs.data?.counts ?? {};
  const sc = subs.data?.counts ?? {};
  const rc = reps.data?.counts ?? {};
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
      <h2 className="mb-1 mt-12 font-mono text-[11px] text-[#666]">Submissions and reports</h2>
      <CellGrid
        cols={4}
        cells={[
          <Stat key="w" label="Waiting for review" value={sc.in_review ?? 0} href="/admin/submissions?status=in_review" />,
          <Stat key="c" label="Being checked" value={(sc.submitted ?? 0) + (sc.checking ?? 0)} href="/admin/submissions" />,
          <Stat key="a" label="Approved" value={sc.approved ?? 0} href="/admin/submissions?status=approved" />,
          <Stat key="r" label="Open reports" value={rc.open ?? 0} href="/admin/reports" />,
        ]}
      />
      <h2 className="mb-1 mt-12 font-mono text-[11px] text-[#666]">People</h2>
      <CellGrid
        cols={4}
        cells={[
          <Stat key="u" label="Accounts" value={data.users} />,
          <Stat key="m" label="Messages to answer" value={mc.open ?? 0} href="/admin/messages" />,
        ]}
      />
    </>
  );
}
