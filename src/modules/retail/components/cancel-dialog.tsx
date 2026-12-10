"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { previewCancel } from "@one/domain/sales/cancel";
import { cancelSale } from "@/modules/sales/actions/sales";
import type { SaleRow } from "@/modules/retail/components/sales-client";

/**
 * ຍົກເລີກບິນ (MANAGE): ເຫດຜົນບັງຄັບ. ມີເງິນຈ່າຍແລ້ວ → ສະແດງເງິນທີ່ຕ້ອງຄືນ ແລະເລືອກ ສົດ / ໂອນ.
 * mount ສະເພາະຕອນເປີດ (state ເລີ່ມໃໝ່ທຸກຄັ້ງ)
 */
export function CancelDialog({ sale, onClose }: { sale: SaleRow & { salesOrderId?: string | null }; onClose: () => void }) {
  const t = useT();
  const c = t.cancelSale;
  const [reason, setReason] = useState("");
  const [method, setMethod] = useState<"CASH" | "TRANSFER">("CASH");
  const [pending, startTransition] = useTransition();
  // ໜ້າຈໍບໍ່ມີຕົ້ນທຶນ / qtyBase → ໃຊ້ສະເພາະຍອດເງິນ (server ຄິດສະຕັອກ ແລະຕົ້ນທຶນເອງ)
  const p = previewCancel({
    total: sale.total,
    paidAmount: sale.paidAmount,
    items: sale.items.map((it) => ({ qty: it.qty, returnedQty: it.returnedQty, qtyBase: 0, costBase: 0 })),
  });
  const paidForeign = sale.payments.some((x) => x.currency !== "LAK" && Number(x.amount) > 0);
  const back = sale.items
    .map((it) => ({ name: it.product.name, unit: it.unitName, qty: Number(it.qty) - Number(it.returnedQty) }))
    .filter((x) => x.qty > 1e-9);

  function submit() {
    startTransition(async () => {
      const res = await cancelSale({ saleId: sale.id, reason: reason.trim(), refundMethod: method });
      if (res.ok) {
        toast.success(res.refundLak > 0 ? c.doneRefund.replace("{n}", formatMoney(res.refundLak)) : c.done);
        onClose();
      } else toast.error(res.error, { duration: 8000 });
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{c.title.replace("{code}", sale.code)}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <dl className="space-y-1 rounded-md bg-muted p-3">
            <div className="flex justify-between gap-3">
              <dt>{c.total}</dt>
              <dd className="tabular-nums">{formatMoney(sale.total)} ₭</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>{c.paid}</dt>
              <dd className="tabular-nums">{formatMoney(sale.paidAmount)} ₭</dd>
            </div>
            {p.debtCancelled > 0 && (
              <div className="flex justify-between gap-3">
                <dt>{c.debt}</dt>
                <dd className="tabular-nums">{formatMoney(p.debtCancelled)} ₭</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 font-semibold">
              <dt>{c.refund}</dt>
              <dd className="tabular-nums">{p.refund > 0 ? `${formatMoney(p.refund)} ₭` : c.noRefund}</dd>
            </div>
          </dl>

          {p.refund > 0 && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span>{c.refundBy}:</span>
                {(["CASH", "TRANSFER"] as const).map((m) => (
                  <Button key={m} type="button" size="sm" variant={method === m ? "default" : "outline"} aria-pressed={method === m} onClick={() => setMethod(m)}>
                    {m === "CASH" ? c.cash : c.transfer}
                  </Button>
                ))}
              </div>
              {method === "CASH" && <p className="text-xs text-muted-foreground">{c.cashHint}</p>}
              {paidForeign && <p className="text-xs text-amber-700 dark:text-amber-400">{c.foreignNote}</p>}
            </div>
          )}

          {back.length > 0 && (
            <div>
              <div className="text-xs text-muted-foreground">{c.stockBack}</div>
              <ul className="mt-1 space-y-0.5">
                {back.map((b, i) => (
                  <li key={i}>
                    {b.name} — {formatQty(b.qty)} {b.unit}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {sale.salesOrderId && <p className="text-xs text-muted-foreground">{c.orderNote}</p>}

          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason">{c.reason}</Label>
            <Input id="cancel-reason" autoFocus maxLength={300} placeholder={c.reasonHint} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              {t.cancel}
            </Button>
            <Button variant="destructive" disabled={pending || !reason.trim()} onClick={submit}>
              {c.confirm}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
