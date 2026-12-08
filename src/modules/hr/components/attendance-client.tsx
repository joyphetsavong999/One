"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { LogIn, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/core/i18n/client";
import { checkIn, checkOut } from "@/modules/hr/actions/attendance";

/** ປຸ່ມລົງເວລາຂອງຕົນເອງ */
export function CheckInCard({ today }: { today: { checkIn: string | null; checkOut: string | null } | null }) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  if (!today) return <p className="rounded-xl border p-4 text-sm text-muted-foreground">{t.hr.notLinked}</p>;
  const act = (fn: typeof checkIn) =>
    startTransition(async () => {
      const res = await fn();
      if (res.ok) router.refresh();
      else toast.error(res.error);
    });
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
      <span className="font-semibold">{t.hr.today}</span>
      {today.checkIn && <span className="text-sm">{t.hr.checkedIn.replace("{time}", format(new Date(today.checkIn), "HH:mm"))}</span>}
      {today.checkOut && <span className="text-sm">{t.hr.checkedOut.replace("{time}", format(new Date(today.checkOut), "HH:mm"))}</span>}
      <div className="ml-auto flex gap-2">
        {!today.checkIn && (
          <Button className="h-11" disabled={pending} onClick={() => act(checkIn)}>
            <LogIn className="size-4" />
            {t.hr.checkIn}
          </Button>
        )}
        {today.checkIn && !today.checkOut && (
          <Button className="h-11" variant="outline" disabled={pending} onClick={() => act(checkOut)}>
            <LogOut className="size-4" />
            {t.hr.checkOut}
          </Button>
        )}
      </div>
    </div>
  );
}
