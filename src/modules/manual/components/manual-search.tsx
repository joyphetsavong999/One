"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useT } from "@/core/i18n/client";

type Entry = { key: string; title: string; sections: { id: string; title: string; text: string }[] };

/** ຄົ້ນຫາຫົວຂໍ້ໃນຄູ່ມືທຸກແອັບ (ຝັ່ງ browser) */
export function ManualSearch({ entries }: { entries: Entry[] }) {
  const t = useT();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const hits = needle
    ? entries.flatMap((e) =>
        e.sections
          .filter((s) => s.title.toLowerCase().includes(needle) || s.text.toLowerCase().includes(needle))
          .map((s) => ({ ...s, app: e.key, appTitle: e.title }))
      )
    : [];
  return (
    <div className="space-y-3">
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder={t.man.search} aria-label={t.man.search} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {needle && (
        <div className="divide-y rounded-xl border bg-card">
          {hits.length === 0 && <p className="p-4 text-sm text-muted-foreground">{t.man.noResult}</p>}
          {hits.map((h) => (
            <Link key={`${h.app}-${h.id}`} href={`/manual/${h.app}#${h.id}`} className="block px-3 py-2 text-sm hover:bg-muted/50">
              <span className="text-muted-foreground">{h.appTitle} › </span>
              <span className="font-medium">{h.title}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
