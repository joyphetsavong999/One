"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ClipboardCheck, Eye, Plus, Printer, Search, ShoppingCart, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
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
import { Label } from "@/components/ui/label";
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
import { ProductPicker, type PickerProduct } from "@/components/shared/product-picker";
import { createQuotation, cancelQuotation } from "@/modules/wholesale/actions/quotes";
import type { QuoteInput } from "@one/domain/wholesale/schemas";
import { createSalesOrderFromQuote } from "@/modules/wholesale/actions/orders";
import { formatMoney, formatQty } from "@/core/currency";
import { useT } from "@/core/i18n/client";

import type { Tier } from "@one/domain/sales/pricing";
import { CustomerPicker, type CustomerOption } from "@/components/shared/customer-picker";
import { itemForProduct, repriceItems, tierPriceOf, type ItemForm, type QuoteProduct } from "@/modules/wholesale/lib/quote-pricing";

type QuoteRow = {
  id: string;
  code: string;
  status: "OPEN" | "ACCEPTED" | "CANCELLED";
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  shipAddress: string | null;
  shipPhone: string | null;
  transport: string | null;
  subtotal: string;
  discount: string;
  total: string;
  note: string | null;
  saleId: string | null;
  createdAt: string;
  customer: { name: string; priceTier?: Tier } | null;
  user: { name: string };
  items: {
    id: string;
    unitName: string;
    qty: string;
    unitPrice: string;
    total: string;
    product: { name: string };
  }[];
};


const WALK_IN = "__walkin__";

function StatusBadge({ status }: { status: QuoteRow["status"] }) {
  const t = useT();
  const label: Record<QuoteRow["status"], string> = {
    OPEN: t.quote.open,
    ACCEPTED: t.quote.accepted,
    CANCELLED: t.quote.cancelled,
  };
  const variant =
    status === "ACCEPTED" ? "success" : status === "OPEN" ? "warning" : "outline";
  return <Badge variant={variant}>{label[status]}</Badge>;
}

export function QuotesClient({
  quotes,
  customers,
  products,
  transportOptions,
}: {
  quotes: QuoteRow[];
  customers: CustomerOption[];
  products: PickerProduct[];
  transportOptions: string[];
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewing, setViewing] = useState<QuoteRow | null>(null);
  const [cancelling, setCancelling] = useState<QuoteRow | null>(null);
  const [pending, startTransition] = useTransition();

  const [customerId, setCustomerId] = useState<string>(WALK_IN);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [shipAddress, setShipAddress] = useState("");
  const [shipPhone, setShipPhone] = useState("");
  const [transport, setTransport] = useState("");
  const [discount, setDiscount] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<ItemForm[]>([]);

  // ລະດັບລາຄາຂອງລູກຄ້າທີ່ເລືອກ (ລູກຄ້າທົ່ວໄປ = ຂາຍຍ່ອຍ). ຂາຍສົ່ງໃຊ້ລາຄາໂຄງການໄດ້
  const tierOf = (id: string): Tier => (customers.find((x) => x.id === id)?.priceTier ?? "RETAIL") as Tier;
  const tier = tierOf(customerId);
  const qProducts = products as unknown as QuoteProduct[];

  /** ເລືອກລູກຄ້າໃນລະບົບ → ເຕີມເບີໂທ/ທີ່ຢູ່ໃຫ້ (ແກ້ທັບໄດ້) + ປ່ຽນລາຄາທຸກແຖວຕາມລະດັບໃໝ່ */
  function selectCustomer(id: string) {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    setCustomerPhone(c?.phone ?? "");
    setCustomerAddress(c?.address ?? "");
    const next = tierOf(id);
    const r = repriceItems(items, qProducts, next);
    setItems(r.items);
    if (r.changed > 0) toast.info(t.wsQuote.repriced.replace("{tier}", t.tier[next]).replace("{n}", String(r.changed)));
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return quotes;
    return quotes.filter(
      (x) =>
        x.code.toLowerCase().includes(q) ||
        x.customer?.name.toLowerCase().includes(q) ||
        x.customerName?.toLowerCase().includes(q)
    );
  }, [quotes, query]);

  const formTotal = items.reduce(
    (sum, i) => sum + Number(i.qty || 0) * Number(i.unitPrice || 0),
    0
  );

  function openNew() {
    setCustomerId(WALK_IN);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerAddress("");
    setShipAddress("");
    setShipPhone("");
    setTransport("");
    setDiscount("");
    setNote("");
    setItems([]);
    setDialogOpen(true);
  }

  function setItem(i: number, patch: Partial<ItemForm>) {
    setItems((list) => list.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  }

  /** ເລືອກສິນຄ້າ → ຫົວໜ່ວຍຖານ + ລາຄາຕາມລະດັບຂອງລູກຄ້າ (ຄົງຈຳນວນເດີມ) */
  function selectProduct(i: number, p: PickerProduct) {
    const next = itemForProduct(p as unknown as QuoteProduct, tier);
    setItem(i, { productId: next.productId, unitId: next.unitId, unitOptions: next.unitOptions, unitPrice: next.unitPrice });
  }

  function submit() {
    if (items.length === 0 || items.some((i) => !i.productId || !i.qty)) {
      return toast.error(t.required);
    }
    const payload: QuoteInput = {
      customerId: customerId === WALK_IN ? null : customerId,
      customerName: customerId === WALK_IN ? customerName : undefined,
      customerPhone,
      customerAddress,
      shipAddress,
      shipPhone,
      transport,
      discount: discount || 0,
      note: note || undefined,
      items: items.map((i) => ({
        productId: i.productId,
        unitId: i.unitId,
        qty: i.qty,
        unitPrice: i.unitPrice || 0,
      })),
    };
    startTransition(async () => {
      const res = await createQuotation(payload);
      if (res.ok) {
        toast.success(t.saveSuccess);
        setDialogOpen(false);
      } else toast.error(res.error);
    });
  }

  function confirmCancel() {
    if (!cancelling) return;
    startTransition(async () => {
      const res = await cancelQuotation(cancelling.id);
      if (res.ok) toast.success(t.saveSuccess);
      else toast.error(res.error);
      setCancelling(null);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button size="sm" className="ml-auto" onClick={openNew}>
          <Plus className="size-4" />
          {t.add}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.quote.code}</TableHead>
              <TableHead>{t.date}</TableHead>
              <TableHead>{t.sale.customer}</TableHead>
              <TableHead className="text-right">{t.sale.grandTotal}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead className="w-32 text-right">{t.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  {t.noData}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((x) => (
              <TableRow key={x.id} className={x.status === "CANCELLED" ? "opacity-50" : ""}>
                <TableCell className="font-mono text-xs">{x.code}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {format(new Date(x.createdAt), "dd/MM/yyyy")}
                </TableCell>
                <TableCell>
                  {x.customer?.name ?? x.customerName ?? t.customer.walkIn}
                </TableCell>
                <TableCell className="text-right">{formatMoney(x.total)}</TableCell>
                <TableCell>
                  <StatusBadge status={x.status} />
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon-sm" onClick={() => setViewing(x)}>
                    <Eye className="size-4" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" asChild title={t.print}>
                    <Link href={`/quotes/${x.id}/print`} target="_blank">
                      <Printer className="size-4" />
                    </Link>
                  </Button>
                  {x.status === "OPEN" && (
                    <>
                      {x.customerId && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title={t.order.fromQuote}
                          aria-label={t.order.fromQuote}
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await createSalesOrderFromQuote(x.id);
                              if (res.ok) toast.success(`${t.order.created} ${res.code ?? ""}`);
                              else toast.error(res.error);
                            })
                          }
                        >
                          <ClipboardCheck className="size-4 text-primary" />
                        </Button>
                      )}
                      {/* ລູກຄ້າໂຄງການ: ໜ້າຮ້ານບໍ່ຂາຍລາຄາໂຄງການ → ອອກບິນຜ່ານໃບສັ່ງຂາຍເທົ່ານັ້ນ */}
                      {x.customer?.priceTier !== "PROJECT" && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          asChild
                          title={t.quote.toSale}
                        >
                          <Link href={`/retail/pos?quote=${x.id}`}>
                            <ShoppingCart className="size-4 text-green-600" />
                          </Link>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title={t.cancel}
                        onClick={() => setCancelling(x)}
                      >
                        <X className="size-4 text-destructive" />
                      </Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* ສ້າງໃບສະເໜີ */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[min(42rem,calc(100%-2rem))]">
          <DialogHeader>
            <DialogTitle>
              {t.add} — {t.quote.title}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>
                  {t.sale.customer}
                  <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-normal text-primary">
                    {t.wsQuote.tierLabel}: {t.tier[tier]}
                  </span>
                </Label>
                <CustomerPicker customers={customers} value={customerId} onSelect={selectCustomer} projectAsRetail={false} />
              </div>
              {customerId === WALK_IN && (
                <div className="space-y-1.5">
                  <Label>{t.customer.name}</Label>
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label>{t.doc.phone}</Label>
                <Input
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.doc.address}</Label>
                <Input
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                />
              </div>
            </div>

            {/* ຂໍ້ມູນຈັດສົ່ງ — ບໍ່ບັງຄັບ, ພິມລົງເອກະສານ + ສົ່ງຕໍ່ໄປບິນຂາຍ */}
            <div className="space-y-2 rounded-lg border p-3">
              <Label className="text-muted-foreground">{t.sale.shippingInfo}</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">{t.doc.address}</Label>
                  <Input
                    value={shipAddress}
                    onChange={(e) => setShipAddress(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{t.doc.phone}</Label>
                  <Input
                    value={shipPhone}
                    onChange={(e) => setShipPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">{t.doc.transport}</Label>
                  <Input
                    list="quote-transport-options"
                    value={transport}
                    onChange={(e) => setTransport(e.target.value)}
                  />
                  <datalist id="quote-transport-options">
                    {transportOptions.map((x) => (
                      <option key={x} value={x} />
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <Label>{t.purchase.addItem}</Label>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() =>
                    setItems((list) => [
                      ...list,
                      { productId: "", unitId: "", unitOptions: [], qty: "", unitPrice: "" },
                    ])
                  }
                >
                  <Plus className="size-3" />
                  {t.add}
                </Button>
              </div>
              {items.length === 0 && (
                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  {t.emptyItems}
                </div>
              )}
              {items.length > 0 && (
                <div className="hidden gap-2 text-xs font-medium text-muted-foreground md:grid md:grid-cols-[minmax(0,1fr)_5.5rem_4.5rem_6.5rem_7.5rem]">
                  <span>{t.product.title}</span>
                  <span>{t.unit.title}</span>
                  <span>{t.sale.qty}</span>
                  <span>{t.sale.unitPrice}</span>
                  <span className="pr-8 text-right">{t.total}</span>
                </div>
              )}
              {items.map((item, i) => {
                const lineTotal =
                  Number(item.qty || 0) * Number(item.unitPrice || 0);
                // ແກ້ລາຄາຕ່ຳກວ່າລາຄາລະດັບ → ເຕືອນ (ບໍ່ຫ້າມ — ຕໍ່ລອງລາຄາໄດ້)
                const tierPrice = tierPriceOf(item, qProducts, tier);
                const belowTier = tierPrice != null && item.unitPrice !== "" && Number(item.unitPrice) < tierPrice - 0.005;
                return (
                  <div
                    key={i}
                    className="grid grid-cols-2 items-end gap-2 rounded-lg border bg-muted/30 p-2.5 md:grid-cols-[minmax(0,1fr)_5.5rem_4.5rem_6.5rem_7.5rem] md:items-center md:rounded-none md:border-0 md:bg-transparent md:p-0"
                  >
                    <div className="col-span-2 space-y-1 md:col-span-1">
                      <Label className="text-xs text-muted-foreground md:hidden">
                        {t.product.title}
                      </Label>
                      <ProductPicker
                        products={products}
                        value={item.productId}
                        onSelect={(p) => selectProduct(i, p)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground md:hidden">
                        {t.unit.title}
                      </Label>
                      <Select
                        value={item.unitId}
                        onValueChange={(v) => {
                          const u = item.unitOptions.find((x) => x.unitId === v);
                          setItem(i, { unitId: v, unitPrice: u?.sellPrice ?? item.unitPrice });
                        }}
                        disabled={!item.productId}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {item.unitOptions.map((u) => (
                            <SelectItem key={u.unitId} value={u.unitId}>
                              {u.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground md:hidden">
                        {t.sale.qty}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0"
                        value={item.qty}
                        onChange={(e) => setItem(i, { qty: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground md:hidden">
                        {t.sale.unitPrice}
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0"
                        value={item.unitPrice}
                        onChange={(e) => setItem(i, { unitPrice: e.target.value })}
                        aria-invalid={belowTier || undefined}
                      />
                    </div>
                    <div className="flex items-center justify-end gap-1">
                      <span className="truncate text-sm font-medium tabular-nums">
                        {lineTotal > 0 ? formatMoney(lineTotal) : "—"}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() => setItems((list) => list.filter((_, j) => j !== i))}
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                    {belowTier && (
                      <p className="col-span-2 text-xs font-medium text-amber-700 md:col-span-5 md:text-right dark:text-amber-400">
                        ⚠️ {t.wsQuote.belowTier.replace("{tier}", t.tier[tier]).replace("{price}", formatMoney(tierPrice!))}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t.sale.discount}</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t.note}</Label>
                <Input value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1 rounded-lg bg-muted/50 p-3 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>{t.sale.subtotal}</span>
                <span className="tabular-nums">{formatMoney(formTotal)} ₭</span>
              </div>
              {Number(discount) > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>{t.sale.discount}</span>
                  <span className="tabular-nums">−{formatMoney(discount)} ₭</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold">
                <span>{t.sale.grandTotal}</span>
                <span className="tabular-nums">
                  {formatMoney(Math.max(0, formTotal - Number(discount || 0)))} ₭
                </span>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t.cancel}
            </Button>
            <Button disabled={pending || items.length === 0} onClick={submit}>
              {t.save}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ລາຍລະອຽດ */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[min(32rem,calc(100%-2rem))]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {viewing?.code}
              {viewing && <StatusBadge status={viewing.status} />}
            </DialogTitle>
          </DialogHeader>
          {viewing && (
            <div className="space-y-3 text-sm">
              <div className="space-y-1 text-muted-foreground">
                <div>
                  {t.sale.customer}:{" "}
                  <span className="text-foreground">
                    {viewing.customer?.name ?? viewing.customerName ?? t.customer.walkIn}
                  </span>
                  {" | "}
                  {t.date}:{" "}
                  <span className="text-foreground">
                    {format(new Date(viewing.createdAt), "dd/MM/yyyy")}
                  </span>
                </div>
                {(viewing.customerPhone || viewing.customerAddress) && (
                  <div>
                    {viewing.customerPhone && (
                      <>
                        {t.doc.phone}:{" "}
                        <span className="text-foreground">{viewing.customerPhone}</span>
                      </>
                    )}
                    {viewing.customerPhone && viewing.customerAddress && " | "}
                    {viewing.customerAddress && (
                      <>
                        {t.doc.address}:{" "}
                        <span className="text-foreground">{viewing.customerAddress}</span>
                      </>
                    )}
                  </div>
                )}
                {(viewing.shipAddress || viewing.shipPhone || viewing.transport) && (
                  <div>
                    {t.sale.shippingInfo}:{" "}
                    <span className="text-foreground">
                      {[viewing.shipAddress, viewing.shipPhone, viewing.transport]
                        .filter(Boolean)
                        .join(" | ")}
                    </span>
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
                        <TableCell className="text-right">
                          {formatMoney(it.unitPrice)}
                        </TableCell>
                        <TableCell className="text-right">{formatMoney(it.total)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="space-y-1 text-right">
                {Number(viewing.discount) > 0 && (
                  <div className="text-muted-foreground">
                    {t.sale.discount}: −{formatMoney(viewing.discount)} ₭
                  </div>
                )}
                <div className="font-bold">
                  {t.sale.grandTotal}: {formatMoney(viewing.total)} ₭
                </div>
              </div>
              {viewing.note && (
                <div className="text-muted-foreground">
                  {t.note}: {viewing.note}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ຢືນຢັນຍົກເລີກ */}
      <AlertDialog open={!!cancelling} onOpenChange={(o) => !o && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t.cancel} — {cancelling?.code}?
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
