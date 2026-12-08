"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/core/i18n/client";
import { decideLeave, requestLeave } from "@/modules/hr/actions/leave";

type Leave = { id: string; code: string; name: string; type: "ANNUAL" | "SICK" | "PERSONAL" | "UNPAID"; startDate: string; endDate: string; days: number; reason: string | null; status: "PENDING" | "APPROVED" | "REJECTED" };

const selectCls = "h-10 w-full rounded-md border bg-background px-2 text-sm";
const variant = { PENDING: "outline", APPROVED: "default", REJECTED: "secondary" } as const;

export function LeaveRequestForm({ linked }: { linked: boolean }) {
  const t = useT();
  const router = useRouter();
  const today = format(new Date(), "yyyy-MM-dd");
  const [v, setV] = useState({ type: "ANNUAL" as Leave["type"], startDate: today, endDate: today, reason: "" });
  const [pending, startTransition] = useTransition();
  if (!linked) return <p className="rounded-xl border p-4 text-sm text-muted-foreground">{t.hr.notLinked}</p>;
  return (
    <form
      className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[10rem_10rem_10rem_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await requestLeave(v);
          if (res.ok) {
            toast.success(t.saveSuccess);
            setV({ ...v, reason: "" });
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="lv-type">{t.hr.leaveType}</Label>
        <select id="lv-type" className={selectCls} value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as Leave["type"] })}>
          {(["ANNUAL", "SICK", "PERSONAL", "UNPAID"] as const).map((k) => (
            <option key={k} value={k}>
              {t.hr[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lv-from">{t.hr.from}</Label>
        <Input id="lv-from" type="date" value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lv-to">{t.hr.to}</Label>
        <Input id="lv-to" type="date" value={v.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lv-reason">{t.hr.reason}</Label>
        <Input id="lv-reason" value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} />
      </div>
      <Button type="submit" disabled={pending}>
        {t.hr.requestLeave}
      </Button>
    </form>
  );
}

export function LeaveList({ leaves, canDecide }: { leaves: Leave[]; canDecide: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="divide-y rounded-xl border bg-card text-sm">
      {leaves.length === 0 && <p className="p-4 text-center text-muted-foreground">—</p>}
      {leaves.map((l) => (
        <div key={l.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
          <span className="font-mono text-xs">{l.code}</span>
          <span>{l.name}</span>
          <span>{t.hr[l.type]}</span>
          <span className="text-muted-foreground">
            {l.startDate} → {l.endDate} ({l.days} {t.hr.days})
          </span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{l.reason}</span>
          <Badge variant={variant[l.status]}>{t.hr[`l${l.status}`]}</Badge>
          {canDecide && l.status === "PENDING" && (
            <>
              <Button
                size="sm"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await decideLeave({ id: l.id, approve: true });
                    if (res.ok) router.refresh();
                    else toast.error(res.error);
                  })
                }
              >
                {t.hr.approve}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await decideLeave({ id: l.id, approve: false });
                    if (res.ok) router.refresh();
                    else toast.error(res.error);
                  })
                }
              >
                {t.hr.reject}
              </Button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
