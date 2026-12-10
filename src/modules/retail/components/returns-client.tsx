"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { PackageMinus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import type { Serialized } from "@/core/db/serialize";
import type { ReturnRows } from "@one/domain/retail/returns";
import { ReturnDialog } from "./return-dialog";

/** ໜ້າຮັບຄືນສິນຄ້າ: ລາຍການໃບ RT- ຕາມຊ່ວງວັນທີ + ປຸ່ມຮັບຄືນ (ຜູ້ຈັດການ) */
export function ReturnsClient({
  rows,
  from,
  to,
  today,
  canManage,
}: {
  rows: Serialized<ReturnRows>;
  from: string;
  to: string;
  today: string;
  canManage: boolean;
}) {
  const t = useT();
  const r = t.ret;
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const go = (next: { from?: string; to?: string }) =>
    router.push(`/retail/returns?from=${next.from ?? from}&to=${next.to ?? to}`);

  const totalRefund = rows.reduce((s, x) => s + Number(x.refundLak), 0);
  const totalAmount = rows.reduce((s, x) => s + Number(x.returnAmount), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="ret-from">{r.from}</Label>
          <Input id="ret-from" type="date" className="w-44" value={from} max={to} onChange={(e) => e.target.value && go({ from: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ret-to">{r.to}</Label>
          <Input id="ret-to" type="date" className="w-44" value={to} min={from} max={today} onChange={(e) => e.target.value && go({ to: e.target.value })} />
        </div>
        <div className="ml-auto">
          {canManage ? (
            <Button onClick={() => setOpen(true)}>
              <PackageMinus className="size-4" />
              {r.newReturn}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">{r.manageOnly}</p>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {rows.length} {r.code} · {r.returnAmount} {formatMoney(totalAmount)} ₭ · {r.refund} {formatMoney(totalRefund)} ₭
        </p>
      )}

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{r.code}</TableHead>
                <TableHead>{r.bill}</TableHead>
                <TableHead>{r.items}</TableHead>
                <TableHead>{r.reason}</TableHead>
                <TableHead className="text-right">{r.refund}</TableHead>
                <TableHead>{r.by}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    {r.empty}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((x) => (
                <TableRow key={x.id} className="align-top">
                  <TableCell className="whitespace-nowrap">
                    <div className="font-mono text-xs">{x.code}</div>
                    <div className="text-xs text-muted-foreground">{format(new Date(x.createdAt), "dd/MM HH:mm")}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    <Link className="underline-offset-2 hover:underline" href={`/sales/${x.sale.id}/print`} target="_blank">
                      {x.sale.code}
                    </Link>
                  </TableCell>
                  <TableCell className="min-w-48 text-sm">
                    {x.items.map((i) => (
                      <div key={i.id}>
                        {i.product.name} × {formatQty(i.qty)} {i.saleItem.unitName}{" "}
                        {!i.restock && (
                          <Badge variant="warning" className="ml-1">
                            {r.scrap}
                          </Badge>
                        )}
                      </div>
                    ))}
                  </TableCell>
                  <TableCell className="text-sm">
                    {r.reasons[x.reason]}
                    {x.note && <div className="text-xs text-muted-foreground">{x.note}</div>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {Number(x.refundLak) > 0 ? (
                      <>
                        {formatMoney(x.refundLak)} ₭
                        <div className="text-xs text-muted-foreground">{x.refundMethod === "TRANSFER" ? r.transfer : t.dayReport.cash}</div>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">{r.noRefund}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{x.user.name}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">{r.oldNote}</p>

      {open && <ReturnDialog onClose={() => setOpen(false)} onDone={() => router.refresh()} />}
    </div>
  );
}
