"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DOC_CONFIG, DOC_TYPES, type DocType } from "@/lib/print";
import { t } from "@/lib/i18n/lo";

/** ແຖບເຄື່ອງມືເທິງໜ້າພິມ — ຈະບໍ່ຖືກພິມອອກ (print:hidden) */
export function PrintToolbar({
  basePath,
  active,
  types = DOC_TYPES,
}: {
  basePath: string; // ເຊັ່ນ /sales/xxx/print
  active: DocType;
  types?: DocType[];
}) {
  const router = useRouter();
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-background p-3 print:hidden">
      <Button variant="ghost" size="sm" onClick={() => router.back()}>
        <ArrowLeft className="size-4" />
        {t.back}
      </Button>
      <div className="flex gap-1">
        {types.map((type) => (
          <Button
            key={type}
            asChild
            size="sm"
            variant={type === active ? "default" : "outline"}
          >
            <Link href={`${basePath}?type=${type}`}>{DOC_CONFIG[type].title}</Link>
          </Button>
        ))}
      </div>
      <Button size="sm" className="ml-auto" onClick={() => window.print()}>
        <Printer className="size-4" />
        {t.print}
      </Button>
    </div>
  );
}
