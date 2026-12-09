"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { format } from "date-fns";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import type { Serialized } from "@/core/db/serialize";
import type { SaleForReturn } from "@one/domain/retail/returns";
import { RETURN_REASONS, type ReturnReason } from "@one/domain/sales/inputs";
import { previewReturn } from "@one/domain/sales/returns";
import { returnSaleItems } from "@/modules/sales/actions/sales";
import { findSaleForReturn } from "@/modules/retail/actions/returns";

type Sale = Serialized<SaleForReturn>;

/**
 * ຮັບຄືນສິນຄ້າ (ໃຊ້ຮ່ວມ: ໜ້າຮັບຄືນ + ປະຫວັດການຂາຍ). Render ສະເພາະຕອນເປີດ (mount ໃໝ່ທຸກເທື່ອ).
 * saleId → ໂຫຼດບິນນັ້ນເລີຍ; ບໍ່ມີ → ສະແກນ / ພິມລະຫັດບິນກ່ອນ.
 * ຕົວຢ່າງຍອດກ່ອນຢືນຢັນ ໃຊ້ສູດດຽວກັບ server (previewReturn)
 */
export function ReturnDialog({
  saleId,
  onClose,
  onDone,
}: {
  saleId?: string;
  onClose: () => void;
  onDone?: (code: string) => void;
}) {
  const t = useT();
  const r = t.ret;
  const [code, setCode] = useState("");
  const [sale, setSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(!!saleId);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [restock, setRestock] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState<ReturnReason | "">("");
  const [note, setNote] = useState("");
  const [refundMethod, setRefundMethod] = useState<"CASH" | "TRANSFER">("CASH");
  const [pending, start] = useTransition();

  const load = (by: { code?: string; id?: string }) =>
    start(async () => {
      try {
        const s = await findSaleForReturn(by);
        if (!s) toast.error(r.notFound);
        setSale(s);
        setQty({});
        setRestock({});
      } catch {
        toast.error(t.errorTitle);
      } finally {
        setLoading(false);
      }
    });

  useEffect(() => {
    if (saleId) load({ id: saleId });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ໂຫຼດເທື່ອດຽວຕອນເປີດ
  }, []);

  const lines = useMemo(
    () =>
      (sale?.items ?? []).map((it) => {
        const remaining = Number(it.qty) - Number(it.returnedQty);
        const q = Number(qty[it.id] || 0);
        return { it, remaining, q, restock: restock[it.id] ?? reason !== "DEFECT" };
      }),
    [sale, qty, restock, reason]
  );
  const chosen = lines.filter((l) => l.q > 0);
  const over = chosen.some((l) => l.q > l.remaining + 1e-9);
  const preview = sale
    ? previewReturn(
        { subtotal: Number(sale.subtotal), discount: Number(sale.discount), total: Number(sale.total), paidAmount: Number(sale.paidAmount) },
        chosen.map((l) => ({ unitPrice: Number(l.it.unitPrice), qty: l.q }))
      )
    : null;
  const nothingLeft = lines.length > 0 && lines.every((l) => l.remaining <= 1e-9);

  function submit() {
    if (!sale) return;
    if (chosen.length === 0) return toast.error(r.nothing);
    if (over) return toast.error(r.over);
    if (!reason) return toast.error(r.pickReason);
    if (reason === "OTHER" && !note.trim()) return toast.error(r.noteRequired);
    start(async () => {
      const res = await returnSaleItems({
        saleId: sale.id,
        reason,
        note: note.trim() || undefined,
        refundMethod,
        items: chosen.map((l) => ({ saleItemId: l.it.id, qty: l.q, restock: l.restock })),
      });
      if (!res.ok) return void toast.error(res.error);
      toast.success(`${r.done} ${res.code}` + (res.refundLak > 0 ? ` · ${r.refund}: ${formatMoney(res.refundLak)} ₭` : ""), {
        duration: 8000,
      });
      onDone?.(res.code);
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {r.title}
            {sale ? ` — ${sale.code}` : ""}
          </DialogTitle>
        </DialogHeader>

        {/* 1. ຊອກບິນ (ເປີດຈາກໜ້າຮັບຄືນ) */}
        {!saleId && (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) load({ code });
            }}
          >
            <div className="flex-1 space-y-1">
              <Label htmlFor="ret-code">{r.billCode}</Label>
              <Input id="ret-code" autoFocus value={code} placeholder={r.billCodeHint} onChange={(e) => setCode(e.target.value)} />
            </div>
            <Button type="submit" variant="outline" disabled={pending || !code.trim()}>
              <Search className="size-4" />
              {r.find}
            </Button>
          </form>
        )}
        {loading && <p className="py-4 text-center text-sm text-muted-foreground">{t.loading}</p>}

        {sale && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {format(new Date(sale.createdAt), "dd/MM/yyyy HH:mm")}
              {sale.customerName ? ` · ${sale.customerName}` : ""} · {t.total} {formatMoney(sale.total)} ₭
            </p>
            {sale.status !== "COMPLETED" ? (
              <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{r.cancelled}</p>
            ) : nothingLeft ? (
              <p className="rounded-md bg-muted p-3 text-sm">{r.fullyReturned}</p>
            ) : (
              <>
                {/* 2. ລາຍການ + ຈຳນວນ + ກັບເຂົ້າສະຕັອກ */}
                <ul className="space-y-2">
                  {lines.map(({ it, remaining, q, restock: back }) => (
                    <li key={it.id} className="rounded-lg border p-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 text-sm">
                          <div className="font-medium">{it.product.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {r.sold} {formatQty(it.qty)} {it.unitName}
                            {Number(it.returnedQty) > 0 && ` · ${r.returned} ${formatQty(it.returnedQty)}`} · {r.canReturn}{" "}
                            {formatQty(remaining)} · {formatMoney(it.unitPrice)} ₭
                          </div>
                        </div>
                        <Input
                          type="number"
                          min={0}
                          max={remaining}
                          step="any"
                          inputMode="decimal"
                          aria-label={`${r.qty} ${it.product.name}`}
                          className={`w-24 ${q > remaining + 1e-9 ? "border-destructive" : ""}`}
                          placeholder="0"
                          disabled={remaining <= 1e-9}
                          value={qty[it.id] ?? ""}
                          onChange={(e) => setQty({ ...qty, [it.id]: e.target.value })}
                        />
                      </div>
                      {q > 0 && (
                        <label className="mt-2 flex items-center gap-2 text-sm">
                          <Checkbox checked={back} onCheckedChange={(v) => setRestock({ ...restock, [it.id]: v === true })} />
                          {back ? r.restock : <span className="text-amber-700 dark:text-amber-400">{r.scrap}</span>}
                        </label>
                      )}
                    </li>
                  ))}
                </ul>

                {/* 3. ເຫດຜົນ + ໝາຍເຫດ */}
                <fieldset className="space-y-2">
                  <legend className="mb-1 text-sm font-medium">{r.reason}</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {RETURN_REASONS.map((k) => (
                      <Button
                        key={k}
                        type="button"
                        size="sm"
                        variant={reason === k ? "default" : "outline"}
                        className="h-auto min-h-9 whitespace-normal py-1.5"
                        aria-pressed={reason === k}
                        onClick={() => {
                          setReason(k);
                          // ເລືອກ "ຂອງເສຍ" → ປິດກັບເຂົ້າສະຕັອກທຸກລາຍການ (ປ່ຽນເອງໄດ້)
                          setRestock({});
                        }}
                      >
                        {r.reasons[k]}
                      </Button>
                    ))}
                  </div>
                  <Input aria-label={t.note} placeholder={r.noteRequired} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
                </fieldset>

                {/* 4. ຕົວຢ່າງຍອດ + ວິທີຄືນເງິນ */}
                {preview && chosen.length > 0 && (
                  <dl className="space-y-1 rounded-md bg-muted p-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt>{r.returnAmount}</dt>
                      <dd className="tabular-nums">{formatMoney(preview.returnAmount)} ₭</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>{r.newTotal}</dt>
                      <dd className="tabular-nums">{formatMoney(preview.newTotal)} ₭</dd>
                    </div>
                    {preview.debtReduction > 0 && (
                      <div className="flex justify-between gap-3">
                        <dt>{r.debtReduction}</dt>
                        <dd className="tabular-nums">{formatMoney(preview.debtReduction)} ₭</dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-3 font-semibold">
                      <dt>{r.refund}</dt>
                      <dd className="tabular-nums">{preview.refund > 0 ? `${formatMoney(preview.refund)} ₭` : r.noRefund}</dd>
                    </div>
                    {preview.refund > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <span>{r.refundMethod}:</span>
                        {(["CASH", "TRANSFER"] as const).map((m) => (
                          <Button
                            key={m}
                            type="button"
                            size="sm"
                            variant={refundMethod === m ? "default" : "outline"}
                            aria-pressed={refundMethod === m}
                            onClick={() => setRefundMethod(m)}
                          >
                            {m === "CASH" ? r.cash : r.transfer}
                          </Button>
                        ))}
                      </div>
                    )}
                  </dl>
                )}

                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={onClose}>
                    {t.cancel}
                  </Button>
                  <Button disabled={pending || chosen.length === 0 || over} onClick={submit}>
                    {t.confirm}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
