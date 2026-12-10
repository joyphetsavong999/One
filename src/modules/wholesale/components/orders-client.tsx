"use client";

import { useMemo, useState, useTransition } from "react";
import { format } from "date-fns";
import { Eye, Printer, Truck, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";
import { cancelSalesOrder, invoiceSalesOrder } from "@/modules/wholesale/actions/orders";

type OrderStatus = "OPEN" | "PARTIAL" | "DELIVERED" | "CANCELLED";

type OrderRow = {
  id: string;
  code: string;
  status: OrderStatus;
  createdAt: string;
  total: string;
  discount: string;
  note: string | null;
  customer: { name: string };
  user: { name: string };
  quotation: { code: string } | null;
  items: {
    id: string;
    unitName: string;
    qty: string;
    deliveredQty: string;
    unitPrice: string;
    total: string;
    product: { name: string };
  }[];
  sales: { id: string; code: string; total: string; createdAt: string; status: string }[];
};

const remaining = (it: OrderRow["items"][number]) => Math.max(Number(it.qty) - Number(it.deliveredQty), 0);

function StatusBadge({ status }: { status: OrderStatus }) {
  const t = useT();
  const variant = status === "DELIVERED" ? "success" : status === "CANCELLED" ? "outline" : status === "PARTIAL" ? "warning" : "secondary";
  return <Badge variant={variant}>{t.order[status]}</Badge>;
}

function InvoiceForm({ order, onDone, canManage }: { order: OrderRow; onDone: () => void; canManage: boolean }) {
  const t = useT();
  const open = order.items.filter((it) => remaining(it) > 1e-9);
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(open.map((it) => [it.id, String(remaining(it))]))
  );
  const [pay, setPay] = useState("");
  const [method, setMethod] = useState<"CASH" | "TRANSFER">("TRANSFER");
  const [vehicleNo, setVehicleNo] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [pending, startTransition] = useTransition();
  // server ບອກວ່າສະຕັອກບໍ່ພໍ → ຜູ້ຈັດການ (MANAGE) ໝາຍອະນຸຍາດ ແລ້ວກົດອອກບິນອີກຄັ້ງ
  const [short, setShort] = useState<string | null>(null);
  const [oversell, setOversell] = useState(false);
  const batchTotal = open.reduce((sum, it) => sum + Number(qty[it.id] || 0) * Number(it.unitPrice), 0);

  return (
    <form
      className="space-y-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await invoiceSalesOrder({
            orderId: order.id,
            lines: open.map((it) => ({ itemId: it.id, qty: qty[it.id] || 0 })),
            payments: Number(pay) > 0 ? [{ method, currency: "LAK", amountReceived: pay }] : [],
            vehicleNo,
            deliveryDate,
            allowOversell: oversell || undefined,
          });
          if (res.ok) {
            toast.success(`${t.order.invoiced} ${res.code}`);
            onDone();
          } else {
            toast.error(res.error, { duration: 8000 });
            if (res.shortages?.length) {
              setShort(res.error);
              setOversell(false);
            }
          }
        });
      }}
    >
      <h3 className="font-semibold">{t.order.invoice}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-1 font-normal">{t.doc.product}</th>
              <th className="py-1 text-right font-normal">{t.order.remaining}</th>
              <th className="py-1 font-normal">{t.order.invoiceQty}</th>
            </tr>
          </thead>
          <tbody>
            {open.map((it) => (
              <tr key={it.id} className="border-t">
                <td className="py-1">{it.product.name}</td>
                <td className="py-1 text-right whitespace-nowrap">
                  {formatQty(remaining(it))} {it.unitName}
                </td>
                <td className="py-1">
                  <Input
                    className="h-10 w-28"
                    inputMode="decimal"
                    aria-label={`${it.product.name} — ${t.order.invoiceQty}`}
                    value={qty[it.id] ?? ""}
                    onChange={(e) => {
                      setQty({ ...qty, [it.id]: e.target.value.replace(/[^\d.]/g, "") });
                      setShort(null); // ປ່ຽນຈຳນວນ → ກວດໃໝ່ຕອນກົດອອກບິນ
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t.total}: <span className="font-semibold">{formatMoney(batchTotal)} ₭</span>
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="pay-now">{t.order.payNow}</Label>
          <div className="flex gap-2">
            <select
              aria-label={t.sale.payment}
              className="h-10 rounded-md border bg-background px-2 text-sm"
              value={method}
              onChange={(e) => setMethod(e.target.value as "CASH" | "TRANSFER")}
            >
              <option value="TRANSFER">{t.sale.transfer}</option>
              <option value="CASH">{t.sale.cash}</option>
            </select>
            <Input id="pay-now" inputMode="decimal" value={pay} onChange={(e) => setPay(e.target.value.replace(/[^\d.]/g, ""))} />
          </div>
          <p className="text-xs text-muted-foreground">{t.order.payHint}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vehicle">{t.doc.vehicle}</Label>
          <Input id="vehicle" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} />
          <Label htmlFor="ddate">{t.sale.deliveryDate}</Label>
          <Input id="ddate" type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
        </div>
      </div>
      {short && (
        <div className="space-y-2 rounded-md border border-amber-500/60 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
          <p className="font-medium text-amber-800 dark:text-amber-300">⚠️ {short}</p>
          {canManage ? (
            <label className="flex items-start gap-2">
              <Checkbox checked={oversell} onCheckedChange={(v) => setOversell(v === true)} className="mt-0.5" />
              <span>{t.sale.oversellAllow}</span>
            </label>
          ) : (
            <p className="text-muted-foreground">{t.sale.askManager}</p>
          )}
        </div>
      )}
      <Button type="submit" disabled={pending || batchTotal <= 0 || (!!short && canManage && !oversell)}>
        <Truck className="size-4" />
        {t.order.invoice}
      </Button>
    </form>
  );
}

export function OrdersClient({ orders, canManage }: { orders: OrderRow[]; canManage: boolean }) {
  const t = useT();
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<OrderRow | null>(null);
  const [pending, startTransition] = useTransition();
  const viewing = useMemo(() => orders.find((o) => o.id === viewingId) ?? null, [orders, viewingId]);

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t.order.reservedHint}</p>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.order.code}</TableHead>
              <TableHead>{t.date}</TableHead>
              <TableHead>{t.sale.customer}</TableHead>
              <TableHead className="text-right">{t.sale.grandTotal}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead className="w-24 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.map((o) => (
              <TableRow key={o.id} className={o.status === "CANCELLED" ? "opacity-50" : ""}>
                <TableCell className="font-mono text-xs">{o.code}</TableCell>
                <TableCell className="whitespace-nowrap">{format(new Date(o.createdAt), "dd/MM/yyyy")}</TableCell>
                <TableCell>{o.customer.name}</TableCell>
                <TableCell className="text-right">{formatMoney(o.total)}</TableCell>
                <TableCell>
                  <StatusBadge status={o.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <Button variant="ghost" size="icon-sm" aria-label={t.printed.viewDoc} onClick={() => setViewingId(o.id)}>
                    <Eye className="size-4" />
                  </Button>
                  {canManage && (o.status === "OPEN" || o.status === "PARTIAL") && (
                    <Button variant="ghost" size="icon-sm" aria-label={t.cancel} title={t.cancel} onClick={() => setCancelling(o)}>
                      <X className="size-4 text-destructive" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {orders.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {t.order.empty}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewingId(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  {viewing.code} · {viewing.customer.name} <StatusBadge status={viewing.status} />
                </DialogTitle>
              </DialogHeader>
              {viewing.quotation && (
                <p className="text-xs text-muted-foreground">
                  {t.order.quote}: {viewing.quotation.code}
                </p>
              )}
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.doc.product}</TableHead>
                      <TableHead className="text-right">{t.order.ordered}</TableHead>
                      <TableHead className="text-right">{t.order.delivered}</TableHead>
                      <TableHead className="text-right">{t.order.remaining}</TableHead>
                      <TableHead className="text-right">{t.sale.unitPrice}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {viewing.items.map((it) => (
                      <TableRow key={it.id}>
                        <TableCell>{it.product.name}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {formatQty(it.qty)} {it.unitName}
                        </TableCell>
                        <TableCell className="text-right">{formatQty(it.deliveredQty)}</TableCell>
                        <TableCell className="text-right font-medium">{formatQty(remaining(it))}</TableCell>
                        <TableCell className="text-right">{formatMoney(it.unitPrice)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {viewing.sales.length > 0 && (
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">{t.order.invoices}</h3>
                  <ul className="space-y-1 text-sm">
                    {viewing.sales.map((s) => (
                      <li key={s.id} className="flex items-center gap-2">
                        <span className="font-mono text-xs">{s.code}</span>
                        <span>{format(new Date(s.createdAt), "dd/MM/yyyy HH:mm")}</span>
                        <span className="ml-auto">{formatMoney(s.total)} ₭</span>
                        <Button variant="ghost" size="icon-sm" asChild title={t.print}>
                          <Link href={`/sales/${s.id}/print`} target="_blank" aria-label={t.print}>
                            <Printer className="size-4" />
                          </Link>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(viewing.status === "OPEN" || viewing.status === "PARTIAL") && (
                <InvoiceForm key={viewing.sales.length} order={viewing} canManage={canManage} onDone={() => setViewingId(null)} />
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!cancelling} onOpenChange={(o) => !o && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.order.cancelConfirm.replace("{code}", cancelling?.code ?? "")}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.close}</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  if (!cancelling) return;
                  const res = await cancelSalesOrder(cancelling.id);
                  if (res.ok) toast.success(t.saveSuccess);
                  else toast.error(res.error);
                  setCancelling(null);
                })
              }
            >
              {t.order.CANCELLED}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
