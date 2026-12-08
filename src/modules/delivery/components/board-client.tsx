"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { createTrip } from "@/modules/delivery/actions/trips";

type Sale = { id: string; code: string; customer: string; address: string; phone: string; deliveryDate: string | null; total: number; itemCount: number; weight: number };
type Vehicle = { id: string; plate: string; name: string; capacityKg: number | null };
type Driver = { id: string; name: string };

const selectCls = "h-10 w-full rounded-md border bg-background px-2 text-sm";

export function BoardClient({ sales, vehicles, drivers, canEdit }: { sales: Sale[]; vehicles: Vehicle[]; drivers: Driver[]; canEdit: boolean }) {
  const t = useT();
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  const weight = useMemo(() => sales.filter((s) => picked.includes(s.id)).reduce((w, s) => w + s.weight, 0), [sales, picked]);
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const overload = vehicle?.capacityKg != null && weight > vehicle.capacityKg;

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">{t.dlv.boardHint}</p>
        {sales.length === 0 && <p className="rounded-xl border p-8 text-center text-muted-foreground">{t.dlv.noPending}</p>}
        {sales.map((s) => {
          const idx = picked.indexOf(s.id);
          return (
            <label key={s.id} className={`flex cursor-pointer gap-3 rounded-xl border bg-card p-3 ${idx >= 0 ? "border-primary ring-1 ring-primary" : ""}`}>
              {canEdit && <Checkbox checked={idx >= 0} onCheckedChange={() => toggle(s.id)} aria-label={s.code} className="mt-1" />}
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  {idx >= 0 && <span className="flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">{idx + 1}</span>}
                  <span className="font-mono font-semibold">{s.code}</span>
                  <span>{s.customer}</span>
                  {s.deliveryDate && (
                    <span className="text-xs text-muted-foreground">
                      {t.dlv.deliveryDate} {format(new Date(s.deliveryDate), "dd/MM")}
                    </span>
                  )}
                </div>
                {s.address && <p className="truncate text-muted-foreground">{s.address}</p>}
                <p className="text-xs text-muted-foreground">
                  {t.dlv.items.replace("{n}", String(s.itemCount))} · {s.weight > 0 ? `${formatMoney(s.weight)} kg · ` : ""}
                  {formatMoney(s.total)} ₭{s.phone && ` · ${s.phone}`}
                </p>
              </div>
            </label>
          );
        })}
      </div>

      {canEdit && (
        <div className="h-fit space-y-3 rounded-xl border bg-card p-4 lg:sticky lg:top-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Truck className="size-4" />
            {t.dlv.newTrip}
          </h2>
          {vehicles.length === 0 && <p className="text-sm text-destructive">{t.dlv.noVehicle}</p>}
          <div className="space-y-1.5">
            <Label htmlFor="trip-vehicle">{t.dlv.vehicle}</Label>
            <select id="trip-vehicle" className={selectCls} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
              <option value="">{t.dlv.pickVehicle}</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate} · {v.name}
                  {v.capacityKg ? ` (${formatMoney(v.capacityKg)} kg)` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trip-driver">{t.dlv.driver}</Label>
            <select id="trip-driver" className={selectCls} value={driverId} onChange={(e) => setDriverId(e.target.value)}>
              <option value="">{t.dlv.pickDriver}</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trip-date">{t.date}</Label>
            <Input id="trip-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trip-note">{t.note}</Label>
            <Input id="trip-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <p className="text-sm">
            {t.dlv.selected.replace("{n}", String(picked.length))} · {t.dlv.weight} {formatMoney(weight)} kg
          </p>
          {overload && (
            <p className="text-sm text-destructive">
              {t.dlv.overload.replace("{w}", formatMoney(weight)).replace("{c}", formatMoney(vehicle!.capacityKg!))}
            </p>
          )}
          <Button
            className="w-full"
            disabled={pending || picked.length === 0 || !vehicleId || !driverId}
            onClick={() =>
              startTransition(async () => {
                const res = await createTrip({ vehicleId, driverId, date, saleIds: picked, note });
                if (res.ok) {
                  toast.success(`${t.saveSuccess} ${res.code ?? ""}`);
                  setPicked([]);
                  setNote("");
                  router.refresh();
                } else toast.error(res.error);
              })
            }
          >
            {t.dlv.newTrip}
          </Button>
        </div>
      )}
    </div>
  );
}
