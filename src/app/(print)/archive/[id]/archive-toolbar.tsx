"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/core/i18n/lo";

/** ແຖບເຄື່ອງມືໜ້າເບິ່ງເອກະສານທີ່ເກັບໄວ້ — ບໍ່ຖືກພິມ (print:hidden) */
export function ArchiveToolbar() {
  const router = useRouter();
  return (
    <div className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background p-3 print:hidden">
      <Button variant="ghost" size="sm" onClick={() => router.back()}>
        <ArrowLeft className="size-4" />
        {t.back}
      </Button>
      <Button size="sm" className="ml-auto" onClick={() => window.print()}>
        <Printer className="size-4" />
        {t.print}
      </Button>
    </div>
  );
}
