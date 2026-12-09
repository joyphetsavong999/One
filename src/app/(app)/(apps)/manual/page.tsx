import Link from "next/link";
import { getT } from "@/core/i18n/server";
import { MANUAL, MANUAL_ORDER } from "@/modules/manual/content";
import { sections } from "@/modules/manual/lib/markdown";
import { ManualSearch } from "@/modules/manual/components/manual-search";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.man.title} — ${t.appName}` };
}

export default async function ManualIndexPage() {
  const t = await getT();
  const entries = MANUAL_ORDER.map((key) => ({ key, title: MANUAL[key].title, sections: sections(MANUAL[key].body) }));
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.man.title}</h1>
      {t.man.langNote && <p className="text-xs text-muted-foreground">{t.man.langNote}</p>}
      <ManualSearch entries={entries} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map((e) => (
          <Link key={e.key} href={`/manual/${e.key}`} className="rounded-xl border bg-card p-4 transition-colors hover:border-primary">
            <div className="font-semibold">{e.key === "start" ? e.title : t.apps[e.key]}</div>
            <ul className="mt-2 space-y-0.5 text-sm text-muted-foreground">
              {e.sections.map((s) => (
                <li key={s.id} className="truncate">
                  {s.title}
                </li>
              ))}
            </ul>
          </Link>
        ))}
      </div>
    </div>
  );
}
