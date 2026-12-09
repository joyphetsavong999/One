"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Clock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/core/i18n/client";
import { openShift } from "@/modules/retail/actions/shifts";

/** ຟອມເປີດກະ — ສະແດງໃນໜ້າ POS ແທນໜ້າຂາຍ ເມື່ອຍັງບໍ່ມີກະເປີດ, ແລະໃນໜ້າກະເງິນສົດ */
export function OpenShiftForm({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await openShift({ openingCash: amount || 0 });
      if (res.ok) {
        toast.success(t.shift.open);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <form
      onSubmit={submit}
      className={compact ? "space-y-3" : "mx-auto mt-8 max-w-sm space-y-4 rounded-xl border bg-card p-6"}
    >
      {!compact && (
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Clock className="size-5" />
          </span>
          <h1 className="text-lg font-bold">{t.shift.mustOpen}</h1>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="opening-cash">{t.shift.openingCash}</Label>
        <Input
          id="opening-cash"
          inputMode="decimal"
          autoFocus={!compact}
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
          placeholder="0"
        />
        <p className="text-xs text-muted-foreground">{t.shift.openHint}</p>
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {t.shift.open}
      </Button>
    </form>
  );
}
