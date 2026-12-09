"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { cancelTrip } from "@/modules/delivery/actions/trips";

export type Stop = {
  id: string;
  seq: number;
  status: "PENDING" | "DELIVERED" | "FAILED";
  receiverName: string | null;
  note: string | null;
  doneAt: string | null;
  proofIds: string[];
  saleId: string;
  saleCode: string;
  customer: string;
  address: string;
  phone: string;
  weight: number;
  items: { name: string; qty: number; unit: string }[];
};
export type Trip = {
  id: string;
  code: string;
  date: string;
  status: "PLANNED" | "IN_PROGRESS" | "DONE" | "CANCELLED";
  startedAt: string | null;
  finishedAt: string | null;
  note: string | null;
  driverId: string;
  vehicle: string;
  driver: string;
  stops: Stop[];
};

export const statusVariant = { PLANNED: "outline", IN_PROGRESS: "default", DONE: "secondary", CANCELLED: "destructive" } as const;

export function StopIcon({ status }: { status: Stop["status"] }) {
  if (status === "DELIVERED") return <CheckCircle2 className="size-4 text-emerald-600" />;
  if (status === "FAILED") return <XCircle className="size-4 text-destructive" />;
  return <CircleDashed className="size-4 text-muted-foreground" />;
}

/** ບັດຖ້ຽວ (ໜ້າຖ້ຽວສົ່ງ ຂອງຜູ້ຈັດການ) */
export function TripCard({ trip, canManage }: { trip: Trip; canManage: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const done = trip.stops.filter((s) => s.status !== "PENDING").length;
  const weight = trip.stops.reduce((w, s) => w + s.weight, 0);
  return (
    <div className="rounded-xl border bg-card p-3 text-sm">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-mono font-semibold">{trip.code}</span>
        <Badge variant={statusVariant[trip.status]}>{t.dlv[trip.status]}</Badge>
        <span className="text-muted-foreground">{format(new Date(trip.date), "dd/MM/yyyy")}</span>
        <span>{trip.vehicle}</span>
        <span className="text-muted-foreground">· {trip.driver}</span>
        <span className="ml-auto text-xs text-muted-foreground">
          {done}/{trip.stops.length} · {formatMoney(weight)} kg
        </span>
        {canManage && (trip.status === "PLANNED" || trip.status === "IN_PROGRESS") && (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                if (!window.confirm(t.dlv.cancelConfirm.replace("{code}", trip.code))) return;
                const res = await cancelTrip(trip.id);
                if (res.ok) router.refresh();
                else toast.error(res.error);
              })
            }
          >
            {t.dlv.cancelTrip}
          </Button>
        )}
      </div>
      {trip.note && <p className="mb-2 text-xs text-muted-foreground">{trip.note}</p>}
      <ol className="space-y-1">
        {trip.stops.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 border-t pt-1">
            <StopIcon status={s.status} />
            <span className="w-5 text-muted-foreground">{s.seq}.</span>
            <span className="font-mono text-xs">{s.saleCode}</span>
            <span>{s.customer}</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.address}</span>
            {s.receiverName && (
              <span className="text-xs">
                {t.dlv.receiver}: {s.receiverName}
              </span>
            )}
            {s.note && <span className="text-xs text-destructive">{s.note}</span>}
            {s.proofIds.map((p) => (
              <a key={p} href={`/api/delivery-proof/${p}`} target="_blank" rel="noreferrer" className="text-xs text-primary underline">
                {t.dlv.proof}
              </a>
            ))}
            {s.doneAt && <span className="text-xs text-muted-foreground">{format(new Date(s.doneAt), "HH:mm")}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
