"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Banknote, CreditCard, Landmark, Search, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { createSale, type SaleInput } from "@/actions/sales";
import { CURRENCIES, formatMoney, formatQty, type CurrencyCode } from "@/lib/currency";
import { t } from "@/lib/i18n/lo";

type Tier = "RETAIL" | "WHOLESALE_CASH" | "WHOLESALE_CREDIT" | "PROJECT";

type PosProduct = {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  categoryId: string;
  baseUnitId: string;
  baseUnit: { name: string };
  sellPrice: string;
  priceWsCash: string | null;
  priceWsCredit: string | null;
  priceProject: string | null;
  stockQty: string;
  units: {
    unitId: string;
    factor: string;
    sellPrice: string;
    barcode: string | null;
    unit: { name: string };
  }[];
};

type CustomerOption = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  priceTier: Tier;
};

/** ລາຄາ/ຫົວໜ່ວຍຖານ ຕາມລະດັບລາຄາ (ບໍ່ຕັ້ງລະດັບນັ້ນ = ໃຊ້ຂາຍຍ່ອຍ) */
function basePriceFor(p: PosProduct, tier: Tier): string {
  const tierPrice =
    tier === "WHOLESALE_CASH"
      ? p.priceWsCash
      : tier === "WHOLESALE_CREDIT"
        ? p.priceWsCredit
        : tier === "PROJECT"
          ? p.priceProject
          : null;
  return tierPrice ?? p.sellPrice;
}

/** ລາຄາ/ຫົວໜ່ວຍທີ່ເລືອກ: ຍ່ອຍໃຊ້ລາຄາຫົວໜ່ວຍໂດຍກົງ, ລະດັບອື่นຄິດ = ຖານ × factor */
function unitPriceFor(p: PosProduct, unitId: string, tier: Tier): string {
  if (unitId === p.baseUnitId) return basePriceFor(p, tier);
  const pu = p.units.find((u) => u.unitId === unitId);
  if (!pu) return basePriceFor(p, tier);
  if (tier === "RETAIL") return pu.sellPrice;
  const tierBase =
    tier === "WHOLESALE_CASH"
      ? p.priceWsCash
      : tier === "WHOLESALE_CREDIT"
        ? p.priceWsCredit
        : p.priceProject;
  if (!tierBase) return pu.sellPrice;
  return String(Number(tierBase) * Number(pu.factor));
}

type ShippingForm = {
  shipAddress: string;
  shipPhone: string;
  transport: string;
  vehicleNo: string;
};

const EMPTY_SHIPPING: ShippingForm = {
  shipAddress: "",
  shipPhone: "",
  transport: "",
  vehicleNo: "",
};

type CartLine = {
  productId: string;
  name: string;
  unitId: string;
  unitName: string;
  unitOptions: { unitId: string; name: string; sellPrice: string }[];
  qty: string;
  unitPrice: string;
};

type PayMethod = "CASH" | "TRANSFER" | "CREDIT";

const WALK_IN = "__walkin__";

export type InitialQuote = {
  quoteId: string;
  customerId: string | null;
  customerName: string;
  discount: string;
  cart: CartLine[];
};

export function PosClient({
  products,
  categories,
  customers,
  rates,
  hotIds = [],
  initialQuote,
}: {
  products: PosProduct[];
  categories: { id: string; name: string }[];
  customers: CustomerOption[];
  rates: { THB: number; USD: number };
  hotIds?: string[];
  initialQuote?: InitialQuote | null;
}) {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState(""); // "" = ທຸກໝວດ
  const [cart, setCart] = useState<CartLine[]>(initialQuote?.cart ?? []);
  const [discount, setDiscount] = useState(initialQuote?.discount ?? "");
  const [payOpen, setPayOpen] = useState(false);
  const [method, setMethod] = useState<PayMethod>("CASH");
  const [currency, setCurrency] = useState<CurrencyCode>("LAK");
  const [amountReceived, setAmountReceived] = useState("");
  const [customerId, setCustomerId] = useState<string>(
    initialQuote?.customerId ?? WALK_IN
  );
  const [customerName, setCustomerName] = useState(
    initialQuote?.customerName ?? ""
  );
  const [quoteId] = useState(initialQuote?.quoteId);
  const [shipping, setShipping] = useState<ShippingForm>(EMPTY_SHIPPING);

  const tier: Tier =
    customers.find((c) => c.id === customerId)?.priceTier ?? "RETAIL";
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryId && p.categoryId !== categoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase() === q ||
        p.units.some((u) => u.barcode?.toLowerCase() === q)
      );
    });
    // ບໍ່ມີຄຳຄົ້ນ → ສິນຄ້າຂາຍດີ 30 ວັນຂຶ້ນກ່ອນ
    if (!q && hotIds.length > 0) {
      const rank = new Map(hotIds.map((id, i) => [id, i]));
      return [...list].sort(
        (a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999)
      );
    }
    return list;
  }, [products, query, categoryId, hotIds]);

  const subtotal = cart.reduce(
    (sum, l) => sum + Number(l.qty || 0) * Number(l.unitPrice || 0),
    0
  );
  const total = Math.max(subtotal - Number(discount || 0), 0);

  const rate = currency === "LAK" ? 1 : rates[currency];
  const amountLak = Number(amountReceived || 0) * rate;
  const change = Math.max(amountLak - total, 0);

  function addToCart(p: PosProduct, unitId?: string) {
    const unitOptions = [
      {
        unitId: p.baseUnitId,
        name: p.baseUnit.name,
        sellPrice: basePriceFor(p, tier),
      },
      ...p.units.map((u) => ({
        unitId: u.unitId,
        name: u.unit.name,
        sellPrice: unitPriceFor(p, u.unitId, tier),
      })),
    ];
    const chosen =
      unitOptions.find((u) => u.unitId === unitId) ?? unitOptions[0];
    setCart((lines) => {
      const idx = lines.findIndex(
        (l) => l.productId === p.id && l.unitId === chosen.unitId
      );
      if (idx >= 0) {
        return lines.map((l, i) =>
          i === idx ? { ...l, qty: String(Number(l.qty || 0) + 1) } : l
        );
      }
      return [
        ...lines,
        {
          productId: p.id,
          name: p.name,
          unitId: chosen.unitId,
          unitName: chosen.name,
          unitOptions,
          qty: "1",
          unitPrice: chosen.sellPrice,
        },
      ];
    });
  }

  /** Enter ໃນຊ່ອງຄົ້ນຫາ = ສະແກນບາໂຄດ → ເພີ່ມໃສ່ກະຕ່າທັນທີ */
  function onSearchEnter() {
    const q = query.trim().toLowerCase();
    if (!q) return;
    for (const p of products) {
      if (p.barcode?.toLowerCase() === q) {
        addToCart(p);
        setQuery("");
        return;
      }
      const pu = p.units.find((u) => u.barcode?.toLowerCase() === q);
      if (pu) {
        addToCart(p, pu.unitId);
        setQuery("");
        return;
      }
    }
    if (filtered.length === 1) {
      addToCart(filtered[0]);
      setQuery("");
    }
  }

  function setLine(i: number, patch: Partial<CartLine>) {
    setCart((lines) => lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }

  function openPay() {
    if (cart.length === 0) return toast.error(t.sale.empty);
    setMethod("CASH");
    setCurrency("LAK");
    setAmountReceived("");
    setPayOpen(true);
  }

  /** ເລືອກລູກຄ້າ → ເຕີມທີ່ຢູ່/ເບີໂທ + ປັບລາຄາທັງກະຕ່າຕາມລະດັບລາຄາຂອງລູກຄ້າ */
  function selectCustomer(id: string) {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    setShipping((s) => ({
      ...s,
      shipAddress: c?.address ?? "",
      shipPhone: c?.phone ?? "",
    }));
    const newTier: Tier = c?.priceTier ?? "RETAIL";
    setCart((lines) =>
      lines.map((l) => {
        const p = products.find((x) => x.id === l.productId);
        if (!p) return l;
        return {
          ...l,
          unitPrice: unitPriceFor(p, l.unitId, newTier),
          unitOptions: l.unitOptions.map((u) => ({
            ...u,
            sellPrice: unitPriceFor(p, u.unitId, newTier),
          })),
        };
      })
    );
  }

  function submit() {
    const payload: SaleInput = {
      customerId: customerId === WALK_IN ? null : customerId,
      customerName: customerId === WALK_IN ? customerName : undefined,
      quoteId,
      ...shipping,
      discount: discount || 0,
      items: cart.map((l) => ({
        productId: l.productId,
        unitId: l.unitId,
        qty: l.qty,
        unitPrice: l.unitPrice,
      })),
      payment: {
        method,
        currency,
        amountReceived: amountReceived || 0,
      },
    };
    startTransition(async () => {
      const res = await createSale(payload);
      if (res.ok) {
        toast.success(
          `${t.saveSuccess} — ${res.code}` +
            (res.changeLak > 0
              ? ` | ${t.sale.change}: ${formatMoney(res.changeLak)} ₭`
              : ""),
          { duration: 6000 }
        );
        setCart([]);
        setDiscount("");
        setCustomerId(WALK_IN);
        setCustomerName("");
        setShipping(EMPTY_SHIPPING);
        setPayOpen(false);
        searchRef.current?.focus();
      } else toast.error(res.error);
    });
  }

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col gap-3 md:flex-row">
      {/* ຊ້າຍ: ຄົ້ນຫາ + ລາຍການສິນຄ້າ */}
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            className="pl-8"
            placeholder={t.sale.scanOrSearch}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSearchEnter();
              }
            }}
            autoFocus
          />
        </div>

        {/* ໝວດສິນຄ້າ — ກົດເພື່ອກັ່ນຕອງ */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <Button
            size="sm"
            variant={categoryId === "" ? "default" : "outline"}
            className="shrink-0"
            onClick={() => setCategoryId("")}
          >
            {t.all}
          </Button>
          {categories.map((c) => (
            <Button
              key={c.id}
              size="sm"
              variant={categoryId === c.id ? "default" : "outline"}
              className="shrink-0"
              onClick={() => setCategoryId(categoryId === c.id ? "" : c.id)}
            >
              {c.name}
            </Button>
          ))}
        </div>

        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => addToCart(p)}
              className="rounded-lg border bg-card p-3 text-left transition-colors hover:bg-accent"
            >
              <div className="line-clamp-2 text-sm font-medium">{p.name}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {formatQty(p.stockQty)} {p.baseUnit.name}
              </div>
              <div className="mt-1 text-sm font-semibold">
                {formatMoney(p.sellPrice)} ₭
              </div>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full py-8 text-center text-sm text-muted-foreground">
              {t.noData}
            </div>
          )}
        </div>
      </div>

      {/* ຂວາ: ກະຕ່າ */}
      <Card className="flex min-h-0 flex-col md:w-96">
        <CardContent className="flex min-h-0 flex-1 flex-col gap-2 p-3">
          <div className="flex items-center gap-2 font-medium">
            <ShoppingCart className="size-4" />
            {t.sale.cart}
            <span className="ml-auto text-sm text-muted-foreground">
              {cart.length}
            </span>
          </div>
          <Separator />
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {cart.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {t.sale.empty}
              </div>
            )}
            {cart.map((l, i) => (
              <div key={`${l.productId}-${l.unitId}`} className="rounded-lg border p-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-medium">{l.name}</div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="-mr-1 -mt-1 shrink-0"
                    onClick={() =>
                      setCart((lines) => lines.filter((_, j) => j !== i))
                    }
                  >
                    <Trash2 className="size-3.5 text-destructive" />
                  </Button>
                </div>
                <div className="mt-1 grid grid-cols-3 gap-1.5">
                  <Select
                    value={l.unitId}
                    onValueChange={(v) => {
                      const u = l.unitOptions.find((x) => x.unitId === v);
                      if (u)
                        setLine(i, {
                          unitId: u.unitId,
                          unitName: u.name,
                          unitPrice: u.sellPrice,
                        });
                    }}
                  >
                    <SelectTrigger size="sm" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {l.unitOptions.map((u) => (
                        <SelectItem key={u.unitId} value={u.unitId}>
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    className="h-8"
                    value={l.qty}
                    onChange={(e) => setLine(i, { qty: e.target.value })}
                  />
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    className="h-8"
                    value={l.unitPrice}
                    onChange={(e) => setLine(i, { unitPrice: e.target.value })}
                  />
                </div>
                <div className="mt-1 text-right text-sm font-medium">
                  {formatMoney(Number(l.qty || 0) * Number(l.unitPrice || 0))} ₭
                </div>
              </div>
            ))}
          </div>
          <Separator />
          <div className="space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t.sale.subtotal}</span>
              <span>{formatMoney(subtotal)} ₭</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{t.sale.discount}</span>
              <Input
                type="number"
                min={0}
                step="any"
                className="h-8 w-28 text-right"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between text-base font-bold">
              <span>{t.sale.grandTotal}</span>
              <span>{formatMoney(total)} ₭</span>
            </div>
          </div>
          <Button className="w-full" size="lg" onClick={openPay} disabled={cart.length === 0}>
            {t.sale.pay}
          </Button>
        </CardContent>
      </Card>

      {/* ຊຳລະເງິນ */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {t.sale.payment} — {formatMoney(total)} ₭
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "CASH", label: t.sale.cash, icon: Banknote },
                  { key: "TRANSFER", label: t.sale.transfer, icon: Landmark },
                  { key: "CREDIT", label: t.sale.credit, icon: CreditCard },
                ] as const
              ).map(({ key, label, icon: Icon }) => (
                <Button
                  key={key}
                  type="button"
                  variant={method === key ? "default" : "outline"}
                  onClick={() => setMethod(key)}
                >
                  <Icon className="size-4" />
                  {label}
                </Button>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label>
                {t.sale.customer}
                {tier !== "RETAIL" && (
                  <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
                    {t.tier[tier]}
                  </span>
                )}
              </Label>
              <Select value={customerId} onValueChange={selectCustomer}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={WALK_IN}>{t.customer.walkIn}</SelectItem>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {c.phone ? ` (${c.phone})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {method === "CREDIT" && customerId === WALK_IN && (
                <p className="text-xs text-destructive">
                  ຂາຍຕິດໜີ້ຕ້ອງເລືອກລູກຄ້າ
                </p>
              )}
              {customerId === WALK_IN && (
                <Input
                  placeholder={`${t.customer.name} (ພິມເອງ — ພິມລົງບິນ)`}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              )}
            </div>

            {/* ຂໍ້ມູນຈັດສົ່ງ — ບໍ່ບັງຄັບ, ພິມລົງບິນ */}
            <div className="space-y-2 rounded-lg border p-3">
              <Label className="text-muted-foreground">{t.sale.shippingInfo}</Label>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">{t.doc.address}</Label>
                  <Input
                    value={shipping.shipAddress}
                    onChange={(e) =>
                      setShipping({ ...shipping, shipAddress: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{t.doc.phone}</Label>
                  <Input
                    value={shipping.shipPhone}
                    onChange={(e) =>
                      setShipping({ ...shipping, shipPhone: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{t.doc.transport}</Label>
                  <Input
                    value={shipping.transport}
                    onChange={(e) =>
                      setShipping({ ...shipping, transport: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">{t.doc.vehicle}</Label>
                  <Input
                    value={shipping.vehicleNo}
                    onChange={(e) =>
                      setShipping({ ...shipping, vehicleNo: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-[7rem_1fr] gap-2">
              <div className="space-y-1.5">
                <Label>ສະກຸນເງິນ</Label>
                <Select
                  value={currency}
                  onValueChange={(v) => setCurrency(v as CurrencyCode)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.label} ({c.symbol})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t.sale.received}</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={amountReceived}
                  onChange={(e) => setAmountReceived(e.target.value)}
                  autoFocus
                />
              </div>
            </div>

            <div className="space-y-1 rounded-lg bg-muted p-3 text-sm">
              {currency !== "LAK" && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    = LAK (ເຣດ {formatMoney(rate)})
                  </span>
                  <span>{formatMoney(amountLak)} ₭</span>
                </div>
              )}
              <div className="flex justify-between font-medium">
                <span>{t.sale.change}</span>
                <span>{formatMoney(change)} ₭</span>
              </div>
              {method === "CREDIT" && amountLak < total && (
                <div className="flex justify-between text-destructive">
                  <span>{t.debtor.outstanding}</span>
                  <span>{formatMoney(total - Math.min(amountLak, total))} ₭</span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPayOpen(false)}>
                {t.cancel}
              </Button>
              <Button
                disabled={
                  pending ||
                  (method === "CREDIT" && customerId === WALK_IN) ||
                  (method !== "CREDIT" && amountLak < total)
                }
                onClick={submit}
              >
                {t.confirm}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
