"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Minimize2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DOC_CONFIG, DOC_TYPES, type DocType } from "@/lib/print";
import { t } from "@/lib/i18n/lo";

/** ແຖບເຄື່ອງມືເທິງໜ້າພິມ — ຈະບໍ່ຖືກພິມອອກ (print:hidden) */
export function PrintToolbar({
  basePath,
  active,
  types = DOC_TYPES,
  autoCompact = false,
}: {
  basePath: string; // ເຊັ່ນ /sales/xxx/print
  active: DocType;
  types?: DocType[];
  /** ຄ່າອັດຕະໂນມັດເມື່ອບໍ່ໄດ້ກົດປຸ່ມ (ລາຍການ >12 ແຖວ) — ໃຫ້ປຸ່ມສະແດງສະຖານະຖືກຕ້ອງ */
  autoCompact?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const compactParam = searchParams.get("compact");
  const compactOn = compactParam !== null ? compactParam === "1" : autoCompact;

  const linkFor = (type: DocType, compact?: string | null) => {
    const sp = new URLSearchParams();
    sp.set("type", type);
    if (compact != null) sp.set("compact", compact);
    return `${basePath}?${sp.toString()}`;
  };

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
            <Link href={linkFor(type, compactParam)}>
              {DOC_CONFIG[type].title}
            </Link>
          </Button>
        ))}
      </div>
      {active !== "receipt" && (
        <Button
          asChild
          size="sm"
          variant={compactOn ? "default" : "outline"}
          title={t.doc.fitOnePage}
        >
          <Link href={linkFor(active, compactOn ? "0" : "1")}>
            <Minimize2 className="size-4" />
            {t.doc.fitOnePage}
          </Link>
        </Button>
      )}
      <Button size="sm" className="ml-auto" onClick={() => window.print()}>
        <Printer className="size-4" />
        {t.print}
      </Button>
    </div>
  );
}
