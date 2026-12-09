"use client";

import { useEffect, useState, useTransition } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatMoney } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import type { Serialized } from "@/core/db/serialize";
import type { HeldBillRows } from "@one/domain/retail/held";
import { discardHeldBill, listHeldBills } from "@/modules/retail/actions/held";

type Row = Serialized<HeldBillRows>[number];
export type ResumeMode = "replace" | "holdFirst";

/**
 * ລາຍການບິນທີ່ພັກ (ທຸກແຄຊເຊຍ). ໂຫຼດໃໝ່ທຸກເທື່ອທີ່ເປີດ — ເຫັນບິນທີ່ເຄື່ອງອື່ນພັກ.
 * POS render ສະເພາະຕອນເປີດ (mount ໃໝ່ທຸກເທື່ອ).
 * ກະຕ່າປັດຈຸບັນບໍ່ຫວ່າງ → ຖາມກ່ອນເອີ້ນຄືນ: ພັກບິນປັດຈຸບັນກ່ອນ / ແທນທີ່ / ຍົກເລີກ
 */
export function HeldBillsDialog({
  open,
  onOpenChange,
  currentUserId,
  canManage,
  cartEmpty,
  onResume,
  onCount,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserId: string;
  canManage: boolean;
  cartEmpty: boolean;
  /** POS ເອີ້ນຄືນ ແລະໃສ່ກະຕ່າ. true = ສຳເລັດ (ປິດ dialog) */
  onResume: (id: string, mode: ResumeMode) => Promise<boolean>;
  onCount: (n: number) => void;
}) {
  const t = useT();
  const h = t.held;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ask, setAsk] = useState<{ id: string; kind: "resume" | "discard" } | null>(null);
  const [pending, start] = useTransition();

  const load = () =>
    start(async () => {
      try {
        const list = await listHeldBills();
        setRows(list);
        onCount(list.length);
      } catch {
        toast.error(t.errorTitle);
        setRows([]);
      }
    });

  // POS ສ້າງ dialog ໃໝ່ທຸກເທື່ອທີ່ເປີດ → ໂຫຼດຕອນ mount (state ເລີ່ມໃໝ່ສະເໝີ)
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ໂຫຼດເທື່ອດຽວຕອນເປີດ
  }, []);

  const resume = (id: string, mode: ResumeMode) =>
    start(async () => {
      if (await onResume(id, mode)) onOpenChange(false);
      else load(); // ເຊັ່ນ ເຄື່ອງອື່ນເອົາໄປກ່ອນ → ໂຫຼດລາຍການໃໝ່
    });

  const discard = (id: string) =>
    start(async () => {
      const r = await discardHeldBill(id);
      if (r.ok) toast.success(h.discarded);
      else toast.error(r.error);
      setAsk(null);
      load();
    });

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {h.heldBills} {rows ? `(${rows.length})` : ""}
          </DialogTitle>
        </DialogHeader>
        {rows === null && <p className="py-6 text-center text-sm text-muted-foreground">{t.loading}</p>}
        {rows?.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{h.empty}</p>}
        <ul className="space-y-2">
          {rows?.map((b) => {
            const at = new Date(b.createdAt);
            const old = at < todayStart;
            const title = b.label || b.customerName || h.walkIn;
            const canDiscard = b.userId === currentUserId || canManage;
            return (
              <li key={b.id} className="rounded-lg border p-3">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="break-words">{title}</span>
                      {old && <Badge variant="secondary">{h.old}</Badge>}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {b.label && b.customerName ? `${b.customerName} · ` : ""}
                      {h.items.replace("{n}", String(b.itemCount))} · {h.heldBy} {b.user.name} ·{" "}
                      <span className="whitespace-nowrap">{format(at, old ? "dd/MM HH:mm" : "HH:mm")}</span>
                    </div>
                  </div>
                  <div className="whitespace-nowrap text-right font-semibold tabular-nums">{formatMoney(b.total)} ₭</div>
                </div>

                {ask?.id === b.id && ask.kind === "resume" ? (
                  <div className="mt-2 space-y-2 rounded-md bg-muted p-2">
                    <p className="text-sm">{h.cartNotEmpty}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={pending} onClick={() => resume(b.id, "holdFirst")}>
                        {h.holdCurrentFirst}
                      </Button>
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => resume(b.id, "replace")}>
                        {h.replace}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={pending} onClick={() => setAsk(null)}>
                        {t.cancel}
                      </Button>
                    </div>
                  </div>
                ) : ask?.id === b.id && ask.kind === "discard" ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-muted p-2">
                    <span className="text-sm">{h.discardConfirm}</span>
                    <Button size="sm" variant="destructive" disabled={pending} onClick={() => discard(b.id)}>
                      {h.discard}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => setAsk(null)}>
                      {t.cancel}
                    </Button>
                  </div>
                ) : (
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      disabled={pending}
                      onClick={() => (cartEmpty ? resume(b.id, "replace") : setAsk({ id: b.id, kind: "resume" }))}
                    >
                      {h.resume}
                    </Button>
                    {canDiscard && (
                      <Button size="sm" variant="ghost" disabled={pending} onClick={() => setAsk({ id: b.id, kind: "discard" })}>
                        {h.discard}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
