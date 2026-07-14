"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n/lo";

// ໜ້າສະແດງເມື່ອເກີດຂໍ້ຜິດພາດທີ່ບໍ່ຄາດຄິດ
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <TriangleAlert className="size-10 text-destructive" />
      <h1 className="text-xl font-bold">{t.errorTitle}</h1>
      <p className="text-sm text-muted-foreground">{t.errorHint}</p>
      <Button onClick={reset}>
        <RotateCcw className="size-4" />
        {t.retry}
      </Button>
    </div>
  );
}
