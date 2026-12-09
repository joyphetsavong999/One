"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Eye, PackageMinus, Pencil, Printer, Search, Truck, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import {
  cancelSale,
  markSaleDelivered,
  returnSaleItems,
  updateSaleShipping,
  type SaleShippingInput,
} from "@/modules/sales/actions/sales";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";

export type SaleRow = {
  id: string;
  code: string;
  status: "COMPLETED" | "CANCELLED";
  channel: "RETAIL" | "WHOLESALE";
  paymentStatus: "PAID" | "PARTIAL" | "UNPAID";
  subtotal: string;
  discount: string;
  total: string;
  paidAmount: string;
  customerName: string | null;
  shipAddress: string | null;
  shipPhone: string | null;
  transport: string | null;
  vehicleNo: string | null;
  deliveryStatus: "NONE" | "PENDING" | "DELIVERED";
  deliveryDate: string | null;
  deliveredAt: string | null;
  note: string | null;
  createdAt: string;
  customer: { name: string } | null;
  user: { name: string };
  items: {
    id: string;
    unitName: string;
    qty: string;
    returnedQty: string;
    unitPrice: string;
    total: string;
    product: { name: string };
  }[];
  payments: {
    id: string;
    method: "CASH" | "TRANSFER" | "OTHER";
    currency: "LAK" | "THB" | "USD";
    amount: string;
    amountForeign: string | null;
    exchangeRate: string | null;
    paidAt: string;
    note: string | null;
  }[];
};

export function PaymentBadge({ status }: { status: SaleRow["paymentStatus"] }) {
  const t = useT();
  const label: Record<SaleRow["paymentStatus"], string> = {
    PAID: t.sale.paid,
    PARTIAL: t.sale.partial,
    UNPAID: t.sale.unpaid,
  };
  const variant =
    status === "PAID" ? "success" : status === "PARTIAL" ? "warning" : "destructive";
  return <Badge variant={variant}>{label[status]}</Badge>;
}

// NONE = ຮັບທີ່ຮ້ານ ບໍ່ຕ້ອງສະແດງ badge ໃຫ້ລົກຕາ
export function DeliveryBadge({ status }: { status: SaleRow["deliveryStatus"] }) {
  const t = useT();
  if (status === "NONE") return null;
  const label: Record<SaleRow["deliveryStatus"], string> = {
    NONE: t.sale.deliveryNone,
    PENDING: t.sale.deliveryPending,
    DELIVERED: t.sale.deliveryDelivered,
  };
  return (
    <Badge variant={status === "PENDING" ? "warning" : "success"}>
      <Truck className="size-3" />
      {label[status]}
    </Badge>
  );
}

export function SalesClient({
  sales,
  canManage,
}: {
  sales: SaleRow[];
  canManage: boolean;
}) {
  const t = useT();
  const METHOD_LABEL: Record<SaleRow["payments"][number]["method"], string> = {
    CASH: t.sale.cash,
    TRANSFER: t.sale.transfer,
    OTHER: t.sale.credit,
  };
  const [query, setQuery] = useState("");
  const [payFilter, setPayFilter] = useState<string>("all");
  const [deliveryFilter, setDeliveryFilter] = useState<string>("all");
  const [viewing, setViewing] = useState<SaleRow | null>(null);
  const [cancelling, setCancelling] = useState<SaleRow | null>(null);
  const [editingShip, setEditingShip] = useState<SaleRow | null>(null);
  const [returning, setReturning] = useState<SaleRow | null>(null);
  const [returnQty, setReturnQty] = useState<Record<string, string>>({});
  const [shipForm, setShipForm] = useState<Required<SaleShippingInput>>({
    customerName: "",
    shipAddress: "",
    shipPhone: "",
    transport: "",
    vehicleNo: "",
    deliveryDate: "",
  });
  const [pending, startTransition] = useTransition();

  function openEditShip(s: SaleRow) {
    setShipForm({
      customerName: s.customerName ?? "",
      shipAddress: s.shipAddress ?? "",
      shipPhone: s.shipPhone ?? "",
      transport: s.transport ?? "",
      vehicleNo: s.vehicleNo ?? "",
      deliveryDate: s.deliveryDate
        ? format(new Date(s.deliveryDate), "yyyy-MM-dd")
        : "",
    });
    setEditingShip(s);
  }

  function submitShip() {
    if (!editingShip) return;
    startTransition(async () => {
      const res = await updateSaleShipping(editingShip.id, shipForm);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setEditingShip(null);
        setViewing(null);
      } else toast.error(res.error);
    });
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sales.filter((s) => {
      if (payFilter !== "all" && s.status === "CANCELLED") return false;
      if (payFilter !== "all" && s.paymentStatus !== payFilter) return false;
      if (deliveryFilter !== "all" && s.status === "CANCELLED") return false;
      if (deliveryFilter !== "all" && s.deliveryStatus !== deliveryFilter)
        return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.customer?.name.toLowerCase().includes(q) ||
        s.user.name.toLowerCase().includes(q)
      );
    });
  }, [sales, query, payFilter, deliveryFilter]);

  function confirmDelivered(s: SaleRow) {
    startTransition(async () => {
      const res = await markSaleDelivered(s.id);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setViewing(null);
      } else toast.error(res.error);
    });
  }

  function openReturn(s: SaleRow) {
    setReturnQty({});
    setReturning(s);
  }

  function submitReturn() {
    if (!returning) return;
    const items = Object.entries(returnQty)
      .filter(([, v]) => Number(v) > 0)
      .map(([saleItemId, qty]) => ({ saleItemId, qty }));
    if (items.length === 0) return toast.error(t.saleReturn.nothing);
    startTransition(async () => {
      const res = await returnSaleItems({ saleId: returning.id, items });
      if (res.ok) {
        toast.success(
          t.saveSuccess +
            (res.refundLak > 0
              ? ` | ${t.saleReturn.refund}: ${formatMoney(res.refundLak)} ₭`
              : ""),
          { duration: 8000 }
        );
        setReturning(null);
        setViewing(null);
      } else toast.error(res.error);
    });
  }

  function confirmCancel() {
    if (!cancelling) return;
    startTransition(async () => {
      const res = await cancelSale(cancelling.id);
      if (res.ok) toast.success(t.saveSuccess);
      else toast.error(res.error);
      setCancelling(null);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Select value={payFilter} onValueChange={setPayFilter}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t.all}</SelectItem>
            <SelectItem value="PAID">{t.sale.paid}</SelectItem>
            <SelectItem value="PARTIAL">{t.sale.partial}</SelectItem>
            <SelectItem value="UNPAID">{t.sale.unpaid}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={deliveryFilter} onValueChange={setDeliveryFilter}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t.sale.deliveryStatus}</SelectItem>
            <SelectItem value="PENDING">{t.sale.deliveryPending}</SelectItem>
            <SelectItem value="DELIVERED">{t.sale.deliveryDelivered}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.sale.code}</TableHead>
              <TableHead>{t.date}</TableHead>
              <TableHead>{t.sale.customer}</TableHead>
              <TableHead className="hidden md:table-cell">{t.sale.seller}</TableHead>
              <TableHead className="text-right">{t.sale.grandTotal}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead className="w-24 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  {t.noData}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((s) => (
              <TableRow key={s.id} className={s.status === "CANCELLED" ? "opacity-50" : ""}>
                <TableCell className="font-mono text-xs">
                  {s.code}
                  {s.channel === "WHOLESALE" && (
                    <Badge variant="secondary" className="ml-1 font-sans font-normal">
                      {t.sale.channelWholesale}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {format(new Date(s.createdAt), "dd/MM/yyyy HH:mm")}
                </TableCell>
                <TableCell>{s.customer?.name ?? s.customerName ?? t.customer.walkIn}</TableCell>
                <TableCell className="hidden md:table-cell">{s.user.name}</TableCell>
                <TableCell className="text-right">{formatMoney(s.total)}</TableCell>
                <TableCell>
                  {s.status === "CANCELLED" ? (
                    <Badge variant="outline">{t.sale.cancelled}</Badge>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      <PaymentBadge status={s.paymentStatus} />
                      <DeliveryBadge status={s.deliveryStatus} />
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon-sm" onClick={() => setViewing(s)}>
                    <Eye className="size-4" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" asChild title={t.print}>
                    <Link href={`/sales/${s.id}/print`} target="_blank">
                      <Printer className="size-4" />
                    </Link>
                  </Button>
                  {canManage && s.status === "COMPLETED" && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title={t.sale.cancelBill}
                      onClick={() => setCancelling(s)}
                    >
                      <X className="size-4 text-destructive" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* ລາຍລະອຽດບິນ */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {viewing?.code}
              {viewing &&
                (viewing.status === "CANCELLED" ? (
                  <Badge variant="outline">{t.sale.cancelled}</Badge>
                ) : (
                  <PaymentBadge status={viewing.paymentStatus} />
                ))}
            </DialogTitle>
          </DialogHeader>
          {viewing && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                <div>
                  {t.sale.customer}:{" "}
                  <span className="text-foreground">
                    {viewing.customer?.name ?? viewing.customerName ?? t.customer.walkIn}
                  </span>
                </div>
                <div>
                  {t.sale.seller}: <span className="text-foreground">{viewing.user.name}</span>
                </div>
                <div className="col-span-2">
                  {t.date}:{" "}
                  <span className="text-foreground">
                    {format(new Date(viewing.createdAt), "dd/MM/yyyy HH:mm")}
                  </span>
                </div>
              </div>

              {/* ຂໍ້ມູນຈັດສົ່ງ */}
              <div className="rounded-lg border p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{t.sale.shippingInfo}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title={t.edit}
                    onClick={() => openEditShip(viewing)}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
                  <div>
                    {t.doc.address}:{" "}
                    <span className="text-foreground">{viewing.shipAddress ?? "—"}</span>
                  </div>
                  <div>
                    {t.doc.phone}:{" "}
                    <span className="text-foreground">{viewing.shipPhone ?? "—"}</span>
                  </div>
                  <div>
                    {t.doc.transport}:{" "}
                    <span className="text-foreground">{viewing.transport ?? "—"}</span>
                  </div>
                  <div>
                    {t.doc.vehicle}:{" "}
                    <span className="text-foreground">{viewing.vehicleNo ?? "—"}</span>
                  </div>
                  <div>
                    {t.sale.deliveryDate}:{" "}
                    <span className="text-foreground">
                      {viewing.deliveryDate
                        ? format(new Date(viewing.deliveryDate), "dd/MM/yyyy")
                        : "—"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {t.sale.deliveryStatus}:{" "}
                    {viewing.deliveryStatus === "NONE" ? (
                      <span className="text-foreground">{t.sale.deliveryNone}</span>
                    ) : (
                      <DeliveryBadge status={viewing.deliveryStatus} />
                    )}
                  </div>
                </div>
                {viewing.deliveryStatus === "PENDING" &&
                  viewing.status === "COMPLETED" && (
                    <Button
                      size="sm"
                      className="mt-2 w-full"
                      disabled={pending}
                      onClick={() => confirmDelivered(viewing)}
                    >
                      <Truck className="size-4" />
                      {t.sale.markDelivered}
                    </Button>
                  )}
                {viewing.deliveryStatus === "DELIVERED" && viewing.deliveredAt && (
                  <div className="mt-1 text-xs text-muted-foreground">
                    {t.sale.deliveryDelivered}:{" "}
                    {format(new Date(viewing.deliveredAt), "dd/MM/yyyy HH:mm")}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.product.title}</TableHead>
                      <TableHead className="text-right">{t.sale.qty}</TableHead>
                      <TableHead className="text-right">{t.sale.unitPrice}</TableHead>
                      <TableHead className="text-right">{t.total}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {viewing.items.map((it) => (
                      <TableRow key={it.id}>
                        <TableCell>{it.product.name}</TableCell>
                        <TableCell className="text-right">
                          {formatQty(it.qty)} {it.unitName}
                        </TableCell>
                        <TableCell className="text-right">{formatMoney(it.unitPrice)}</TableCell>
                        <TableCell className="text-right">{formatMoney(it.total)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-1 text-right">
                <div className="text-muted-foreground">
                  {t.sale.subtotal}: {formatMoney(viewing.subtotal)} ₭
                </div>
                {Number(viewing.discount) > 0 && (
                  <div className="text-muted-foreground">
                    {t.sale.discount}: −{formatMoney(viewing.discount)} ₭
                  </div>
                )}
                <div className="font-bold">
                  {t.sale.grandTotal}: {formatMoney(viewing.total)} ₭
                </div>
                {viewing.paymentStatus !== "PAID" && viewing.status === "COMPLETED" && (
                  <div className="text-destructive">
                    {t.debtor.outstanding}:{" "}
                    {formatMoney(Number(viewing.total) - Number(viewing.paidAmount))} ₭
                  </div>
                )}
              </div>

              {viewing.payments.length > 0 && (
                <div className="space-y-1">
                  <div className="font-medium">{t.sale.payment}</div>
                  {viewing.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex justify-between rounded-md bg-muted px-2 py-1.5"
                    >
                      <span className="text-muted-foreground">
                        {format(new Date(p.paidAt), "dd/MM/yyyy HH:mm")} — {METHOD_LABEL[p.method]}
                        {p.currency !== "LAK" && p.amountForeign
                          ? ` (${formatMoney(p.amountForeign)} ${p.currency})`
                          : ""}
                      </span>
                      <span>{formatMoney(p.amount)} ₭</span>
                    </div>
                  ))}
                </div>
              )}

              {viewing.note && (
                <div className="text-muted-foreground">
                  {t.note}: {viewing.note}
                </div>
              )}

              {/* ພິມເອກະສານ 3 ແບບ + ຮັບຄືນ */}
              <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
                {canManage && viewing.status === "COMPLETED" && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mr-auto text-destructive"
                    onClick={() => openReturn(viewing)}
                  >
                    <PackageMinus className="size-4" />
                    {t.saleReturn.title}
                  </Button>
                )}
                {(
                  [
                    ["invoice", t.doc.invoice],
                    ["general", t.doc.general],
                    ["delivery", t.doc.delivery],
                    ["quote", t.doc.quote],
                  ] as const
                ).map(([type, label]) => (
                  <Button key={type} variant="outline" size="sm" asChild>
                    <Link href={`/sales/${viewing.id}/print?type=${type}`} target="_blank">
                      <Printer className="size-4" />
                      {label}
                    </Link>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ຮັບຄືນສິນຄ້າບາງລາຍການ */}
      <Dialog open={!!returning} onOpenChange={(o) => !o && setReturning(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t.saleReturn.title} — {returning?.code}
            </DialogTitle>
          </DialogHeader>
          {returning && (
            <div className="space-y-3">
              {returning.items.map((it) => {
                const remaining = Number(it.qty) - Number(it.returnedQty);
                return (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2 rounded-lg border p-2.5"
                  >
                    <div className="text-sm">
                      <div className="font-medium">{it.product.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {t.sale.qty}: {formatQty(it.qty)} {it.unitName}
                        {Number(it.returnedQty) > 0 &&
                          ` | ${t.saleReturn.returned}: ${formatQty(it.returnedQty)}`}
                      </div>
                    </div>
                    <Input
                      type="number"
                      min={0}
                      max={remaining}
                      step="any"
                      className="w-24"
                      placeholder="0"
                      disabled={remaining <= 0}
                      value={returnQty[it.id] ?? ""}
                      onChange={(e) =>
                        setReturnQty({ ...returnQty, [it.id]: e.target.value })
                      }
                    />
                  </div>
                );
              })}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setReturning(null)}>
                  {t.cancel}
                </Button>
                <Button disabled={pending} onClick={submitReturn}>
                  {t.confirm}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ແກ້ໄຂຂໍ້ມູນຈັດສົ່ງ */}
      <Dialog open={!!editingShip} onOpenChange={(o) => !o && setEditingShip(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {t.sale.shippingInfo} — {editingShip?.code}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitShip();
            }}
            className="space-y-3"
          >
            {!editingShip?.customer && (
              <div className="space-y-1.5">
                <Label>{t.customer.name}</Label>
                <Input
                  value={shipForm.customerName}
                  onChange={(e) =>
                    setShipForm({ ...shipForm, customerName: e.target.value })
                  }
                  autoFocus
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>{t.doc.address}</Label>
              <Input
                value={shipForm.shipAddress}
                onChange={(e) =>
                  setShipForm({ ...shipForm, shipAddress: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t.doc.phone}</Label>
              <Input
                value={shipForm.shipPhone}
                onChange={(e) =>
                  setShipForm({ ...shipForm, shipPhone: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t.doc.transport}</Label>
                <Input
                  value={shipForm.transport}
                  onChange={(e) =>
                    setShipForm({ ...shipForm, transport: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.doc.vehicle}</Label>
                <Input
                  value={shipForm.vehicleNo}
                  onChange={(e) =>
                    setShipForm({ ...shipForm, vehicleNo: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t.sale.deliveryDate}</Label>
              <Input
                type="date"
                value={shipForm.deliveryDate}
                onChange={(e) =>
                  setShipForm({ ...shipForm, deliveryDate: e.target.value })
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingShip(null)}
              >
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {t.save}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ຢືນຢັນຍົກເລີກບິນ */}
      <AlertDialog open={!!cancelling} onOpenChange={(o) => !o && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t.sale.cancelBill} — {cancelling?.code}?
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction disabled={pending} onClick={confirmCancel}>
              {t.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
