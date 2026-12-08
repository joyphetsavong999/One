"use client";

import { useState, useTransition } from "react";
import { ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { createPurchaseRequest } from "@/modules/purchasing/actions/requests";

type Row = { id: string; sku: string; name: string; unit: string; stock: number; minStock: number; reserved: number };

/** ສິນຄ້າຕ່ຳກວ່າຈຸດສັ່ງຊື້ + ປຸ່ມຂໍຊື້ (ເຕີມໃຫ້ຮອດ 2 ເທົ່າຂອງຈຸດສັ່ງຊື້) */
export function AlertsClient({ rows, canRequest }: { rows: Row[]; canRequest: boolean }) {
  const t = useT();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  if (rows.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{t.stockExtra.noLow}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.doc.product}</TableHead>
            <TableHead className="text-right">{t.stock.balance}</TableHead>
            <TableHead className="text-right">{t.stockExtra.reserved}</TableHead>
            <TableHead className="text-right">{t.product.minStock}</TableHead>
            {canRequest && <TableHead className="text-right">{t.actions}</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const qty = Math.max(Math.ceil(r.minStock * 2 - Math.max(r.stock, 0)), 1);
            return (
              <TableRow key={r.id}>
                <TableCell>
                  <div className="font-medium">{r.name}</div>
                  <div className="font-mono text-xs text-muted-foreground">{r.sku}</div>
                </TableCell>
                <TableCell className="text-right font-medium text-destructive">
                  {formatQty(r.stock)} {r.unit}
                </TableCell>
                <TableCell className="text-right">{r.reserved > 0 ? formatQty(r.reserved) : "—"}</TableCell>
                <TableCell className="text-right">{formatQty(r.minStock)}</TableCell>
                {canRequest && (
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending || done.has(r.id)}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await createPurchaseRequest({ items: [{ productId: r.id, qtyBase: qty }] });
                          if (res.ok) {
                            toast.success(`${t.stockExtra.requested} ${res.code ?? ""}`);
                            setDone(new Set(done).add(r.id));
                          } else toast.error(res.error);
                        })
                      }
                    >
                      <ClipboardList className="size-4" />
                      {done.has(r.id) ? t.stockExtra.requested : `${t.stockExtra.requestBuy} ${formatQty(qty)}`}
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
