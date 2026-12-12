import { notFound } from "next/navigation";
import { apiGet } from "../../../lib/server";
import type { InsightDetail } from "../../types";
import { InsightEditor } from "./InsightEditor";

export const metadata = { title: "Review" };

export default async function AdminInsight({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, status } = await apiGet<InsightDetail>(`/admin/insights/${id}`);
  if (status === 404) notFound();
  if (!data) return <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>;
  return <InsightEditor initial={data} />;
}
