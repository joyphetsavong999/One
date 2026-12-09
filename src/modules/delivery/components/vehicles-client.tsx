"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { addVehicleCost, deleteVehicleCost, saveVehicle } from "@/modules/delivery/actions/vehicles";

type Cost = { id: string; date: string; type: "FUEL" | "REPAIR" | "OTHER"; amount: number; method: string; note: string | null; user: string };
type Vehicle = { id: string; plate: string; name: string; capacityKg: number | null; isActive: boolean; note: string | null; costTotal: number; costs: Cost[] };

const selectCls = "h-10 w-full rounded-md border bg-background px-2 text-sm";

export function VehiclesClient({ vehicles, canEdit, canManage }: { vehicles: Vehicle[]; canEdit: boolean; canManage: boolean }) {
  const t = useT();
  const router = useRouter();
  const [editing, setEditing] = useState<Vehicle | "new" | null>(null);
  const [costFor, setCostFor] = useState<Vehicle | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      {canManage && (
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="size-4" />
          {t.dlv.addVehicle}
        </Button>
      )}
      {vehicles.length === 0 && <p className="rounded-xl border p-8 text-center text-muted-foreground">{t.dlv.noVehicle}</p>}
      {vehicles.map((v) => (
        <div key={v.id} className="rounded-xl border bg-card p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold">{v.plate}</span>
            <span>{v.name}</span>
            {v.capacityKg != null && <span className="text-muted-foreground">{formatMoney(v.capacityKg)} kg</span>}
            {!v.isActive && <Badge variant="secondary">{t.dlv.inactive}</Badge>}
            <span className="ml-auto text-xs text-muted-foreground">
              {t.dlv.costTotal}: <span className="font-semibold text-foreground">{formatMoney(v.costTotal)} ₭</span>
            </span>
            {canEdit && (
              <Button size="sm" variant="outline" onClick={() => setCostFor(v)}>
                {t.dlv.addCost}
              </Button>
            )}
            {canManage && (
              <Button size="icon" variant="ghost" aria-label={t.edit} onClick={() => setEditing(v)}>
                <Pencil className="size-4" />
              </Button>
            )}
          </div>
          {v.costs.length > 0 && (
            <ul className="mt-2 divide-y border-t">
              {v.costs.map((c) => (
                <li key={c.id} className="flex items-center gap-2 py-1">
                  <span className="text-muted-foreground">{format(new Date(c.date), "dd/MM/yyyy")}</span>
                  <span>{t.dlv[c.type]}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{c.note}</span>
                  <span className="text-xs text-muted-foreground">{c.user}</span>
                  <span className="tabular-nums">{formatMoney(c.amount)} ₭</span>
                  {canManage && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t.delete}
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          if (!window.confirm(t.delete + "?")) return;
                          const res = await deleteVehicleCost(c.id);
                          if (res.ok) router.refresh();
                          else toast.error(res.error);
                        })
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {editing && <VehicleDialog vehicle={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {costFor && <CostDialog vehicle={costFor} onClose={() => setCostFor(null)} />}
    </div>
  );
}

function VehicleDialog({ vehicle, onClose }: { vehicle: Vehicle | null; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const [v, setV] = useState({
    plate: vehicle?.plate ?? "",
    name: vehicle?.name ?? "",
    capacityKg: vehicle?.capacityKg != null ? String(vehicle.capacityKg) : "",
    isActive: vehicle?.isActive ?? true,
    note: vehicle?.note ?? "",
  });
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{vehicle ? `${t.edit} ${vehicle.plate}` : t.dlv.addVehicle}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="v-plate">{t.dlv.plate}</Label>
              <Input id="v-plate" value={v.plate} onChange={(e) => setV({ ...v, plate: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="v-name">{t.dlv.vehicleName}</Label>
              <Input id="v-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="v-cap">{t.dlv.capacity}</Label>
              <Input id="v-cap" inputMode="decimal" value={v.capacityKg} onChange={(e) => setV({ ...v, capacityKg: e.target.value.replace(/[^\d.]/g, "") })} />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch id="v-active" checked={v.isActive} onCheckedChange={(c) => setV({ ...v, isActive: c })} />
              <Label htmlFor="v-active">{v.isActive ? "✓" : t.dlv.inactive}</Label>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="v-note">{t.note}</Label>
            <Input id="v-note" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
          </div>
          <Button
            className="w-full"
            disabled={pending || !v.plate.trim() || !v.name.trim()}
            onClick={() =>
              startTransition(async () => {
                const res = await saveVehicle({ id: vehicle?.id, ...v });
                if (res.ok) {
                  toast.success(t.saveSuccess);
                  onClose();
                  router.refresh();
                } else toast.error(res.error);
              })
            }
          >
            {t.save}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CostDialog({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const [v, setV] = useState({ date: format(new Date(), "yyyy-MM-dd"), type: "FUEL" as Cost["type"], amount: "", method: "CASH" as "CASH" | "TRANSFER", note: "" });
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t.dlv.addCost} — {vehicle.plate}
          </DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">{t.dlv.costHint}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="c-date">{t.date}</Label>
            <Input id="c-date" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-type">{t.acc.type}</Label>
            <select id="c-type" className={selectCls} value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as Cost["type"] })}>
              {(["FUEL", "REPAIR", "OTHER"] as const).map((k) => (
                <option key={k} value={k}>
                  {t.dlv[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-amt">{t.expense.amount}</Label>
            <Input id="c-amt" inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value.replace(/[^\d.]/g, "") })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-method">{t.sale.payment}</Label>
            <select id="c-method" className={selectCls} value={v.method} onChange={(e) => setV({ ...v, method: e.target.value as "CASH" | "TRANSFER" })}>
              <option value="CASH">{t.sale.cash}</option>
              <option value="TRANSFER">{t.sale.transfer}</option>
            </select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="c-note">{t.note}</Label>
          <Input id="c-note" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
        </div>
        <Button
          disabled={pending || !(Number(v.amount) > 0)}
          onClick={() =>
            startTransition(async () => {
              const res = await addVehicleCost({ vehicleId: vehicle.id, ...v });
              if (res.ok) {
                toast.success(t.saveSuccess);
                onClose();
                router.refresh();
              } else toast.error(res.error);
            })
          }
        >
          {t.save}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
