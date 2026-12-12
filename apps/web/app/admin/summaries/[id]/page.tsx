import { notFound } from "next/navigation";
import { apiGet } from "../../../lib/server";
import type { SummaryDetail } from "../../types";
import { SummaryEditor } from "./SummaryEditor";

export const metadata = { title: "Summary" };

export default async function AdminSummary({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, status } = await apiGet<SummaryDetail>(`/admin/summaries/${id}`);
  if (status === 404) notFound();
  if (!data) return <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>;
  return <SummaryEditor initial={data} />;
}
