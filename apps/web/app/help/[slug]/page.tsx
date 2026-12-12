import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "../../components/site/PageShell";
import { HELP_ARTICLES, helpArticle, helpCategory } from "../articles";

export const dynamicParams = false;

export function generateStaticParams() {
  return HELP_ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = helpArticle((await params).slug);
  return a ? { title: `${a.title} · Help`, description: a.summary } : {};
}

export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const article = helpArticle((await params).slug);
  if (!article) notFound();
  const category = helpCategory(article.category);
  const related = HELP_ARTICLES.filter((a) => a.category === article.category && a.slug !== article.slug);

  return (
    <PageShell>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,680px)_minmax(0,1fr)] lg:gap-20">
        <article className="min-w-0">
          <nav aria-label="Breadcrumb" className="font-mono text-[11px] text-[#666]">
            <Link href="/help" className="hover:text-white">
              Help center
            </Link>{" "}
            / {category.title}
          </nav>
          <h1 className="mt-4 text-[34px] font-medium leading-[40px] tracking-[-0.045em] text-white">{article.title}</h1>
          <p className="mt-4 text-[15px] leading-[23px] tracking-[-0.01em] text-[#bcbcbc]">{article.summary}</p>
          <div className="prose-folio mt-10">{article.body}</div>
          <p className="mt-12 border-t border-[#191919] pt-6 text-[13px] text-[#8a8a8a]">
            Didn&rsquo;t answer your question?{" "}
            <Link href="/contact?topic=help" className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">
              Contact us
            </Link>
            .
          </p>
        </article>
        {related.length > 0 && (
          <aside className="min-w-0 lg:sticky lg:top-10 lg:self-start lg:pt-[52px]">
            <p className="font-mono text-[11px] text-[#666]">More in {category.title}</p>
            <ul className="mt-4 space-y-3 border-l border-[#191919] pl-4">
              {related.map((a) => (
                <li key={a.slug}>
                  <Link href={`/help/${a.slug}`} className="text-[13px] text-[#8a8a8a] transition-colors hover:text-white">
                    {a.title}
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </PageShell>
  );
}
