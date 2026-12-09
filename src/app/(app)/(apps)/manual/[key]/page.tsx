import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/core/i18n/server";
import { MANUAL, MANUAL_ORDER, type ManualKey } from "@/modules/manual/content";
import { Markdown, sections } from "@/modules/manual/lib/markdown";

const isKey = (k: string): k is ManualKey => (MANUAL_ORDER as string[]).includes(k);

export function generateStaticParams() {
  return MANUAL_ORDER.map((key) => ({ key }));
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const [{ key }, t] = await Promise.all([params, getT()]);
  return { title: `${isKey(key) ? MANUAL[key].title : ""} — ${t.man.title}` };
}

export default async function ManualPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isKey(key)) notFound();
  const t = await getT();
  const doc = MANUAL[key];
  const toc = sections(doc.body);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/manual" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" />
        {t.man.back}
      </Link>
      <h1 className="text-xl font-bold">{key === "start" ? doc.title : t.apps[key]}</h1>
      {t.man.langNote && <p className="text-xs text-muted-foreground">{t.man.langNote}</p>}
      <nav className="flex flex-wrap gap-2 text-sm">
        {toc.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="rounded-full border px-3 py-1 hover:border-primary">
            {s.title}
          </a>
        ))}
      </nav>
      <article className="rounded-xl border bg-card p-4">
        <Markdown source={doc.body} />
      </article>
    </div>
  );
}
