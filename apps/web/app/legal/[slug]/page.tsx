import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LEGAL_DOCS, legalDoc } from "../docs";
import { DraftNotice, LegalShell } from "../LegalShell";

export const dynamicParams = false;

export function generateStaticParams() {
  return LEGAL_DOCS.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const doc = legalDoc((await params).slug);
  return doc ? { title: doc.title, description: doc.summary } : {};
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const doc = legalDoc((await params).slug);
  if (!doc) notFound();
  return (
    <LegalShell active={doc.slug}>
      <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em] text-white">{doc.title}</h1>
      <p className="mt-4 text-[15px] leading-[23px] tracking-[-0.01em] text-[#bcbcbc]">{doc.summary}</p>
      <DraftNotice />
      <article className="prose-folio mt-10">{doc.body}</article>
    </LegalShell>
  );
}
