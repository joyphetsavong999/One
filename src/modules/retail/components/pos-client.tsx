"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Package, Plus, Search, ShoppingCart, Trash2, X } from "lucide-react";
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
import { createSale, type SaleInput } from "@/modules/sales/actions/sales";
import { CURRENCIES, formatMoney, formatQty, type CurrencyCode } from "@/core/currency";
import {
  computeChange,
  computeReceivedLak,
  computeShortfall,
  computeSubtotal,
  computeTotal,
} from "@/modules/sales";
import { useT } from "@/core/i18n/client";

type Tier = "RETAIL" | "WHOLESALE_CASH" | "WHOLESALE_CREDIT" | "PROJECT";

/** ຮູບສິນຄ້າ — ບໍ່ມີຮູບ → ໄອຄອນ placeholder (ໃຫ້ທຸກໃບເປັນລະບຽບເທົ່າກັນ) */
function ProductThumb({
  src,
  className,
  iconCls = "size-5",
}: {
  src: string | null;
  className?: string;
  iconCls?: string;
}) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={`object-cover ${className ?? ""}`} />;
  }
  return (
    <div
      className={`flex items-center justify-center bg-muted text-muted-foreground ${className ?? ""}`}
    >
      <Package className={iconCls} />
    </div>
  );
}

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
  minStock: string;
  weightPerUnit: string | null;
  image: string | null;
  description: string | null;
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
  deliveryDate: string;
};

const EMPTY_SHIPPING: ShippingForm = {
  shipAddress: "",
  shipPhone: "",
  transport: "",
  vehicleNo: "",
  deliveryDate: "",
};

type CartLine = {
  productId: string;
  name: string;
  unitId: string;
  unitName: string;
  unitOptions: { unitId: string; name: string; sellPrice: string }[];
  qty: string;
  unitPrice: string;
  extraQty?: string; // ເສັ້ນເສດ (ຫົວໜ່ວຍຖານ) ເມື່ອຂາຍເປັນມັດ — ວ່າງ = ບໍ່ມີ
  weightActual?: string; // ນ້ຳໜັກຊັ່ງຈິງ (ວ່າງ = ຄິດເອງ)
};

/** ລາຄາ/ຫົວໜ່ວຍຖານ ຂອງລາຍການ (ໃຊ້ຄິດເສັ້ນເສດ) — ຫົວໜ່ວຍທຳອິດຄືຖານ */
function baseUnitOf(line: CartLine) {
  return line.unitOptions[0];
}

/** ຂາຍເປັນມັດ (ຫົວໜ່ວຍທີ່ເລືອກ ≠ ຖານ) → ເປີດຊ່ອງ "ເສັ້ນເສດ" */
function isBundleLine(line: CartLine) {
  return !!baseUnitOf(line) && line.unitId !== baseUnitOf(line).unitId;
}

type PayLine = {
  method: "CASH" | "TRANSFER";
  currency: CurrencyCode;
  amount: string;
};

const NEW_PAY_LINE: PayLine = { method: "CASH", currency: "LAK", amount: "" };

const WALK_IN = "__walkin__";

export type InitialQuote = {
  quoteId: string;
  customerId: string | null;
  customerName: string;
  discount: string;
  shipAddress: string;
  shipPhone: string;
  transport: string;
  cart: CartLine[];
};

/** ຈຳນວນຂອງລາຍການເປັນຫົວໜ່ວຍຖານ (ໄວ້ທຽບກັບສະຕັອກ) — ລວມເສັ້ນເສດ */
function baseQtyOf(line: CartLine, p: PosProduct): number {
  const extra = Number(line.extraQty || 0); // ເສັ້ນເສດ (ຫົວໜ່ວຍຖານ)
  if (line.unitId === p.baseUnitId) return Number(line.qty || 0) + extra;
  const pu = p.units.find((u) => u.unitId === line.unitId);
  return Number(line.qty || 0) * Number(pu?.factor ?? 1) + extra;
}

/** ຍอดรวมของลาຍการ (มัด + เส้นเศษ) ເປັນ LAK */
function lineTotal(line: CartLine): number {
  const main = Number(line.qty || 0) * Number(line.unitPrice || 0);
  if (!isBundleLine(line)) return main;
  const extra =
    Number(line.extraQty || 0) * Number(baseUnitOf(line).sellPrice || 0);
  return main + extra;
}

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
  const t = useT();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false); // ເປີດ dropdown ຜົນຄົ້ນຫາ
  const [categoryId, setCategoryId] = useState(""); // "" = ທຸກໝວດ
  const [cart, setCart] = useState<CartLine[]>(initialQuote?.cart ?? []);
  const [discount, setDiscount] = useState(initialQuote?.discount ?? "");
  const [payOpen, setPayOpen] = useState(false);
  const [payLines, setPayLines] = useState<PayLine[]>([NEW_PAY_LINE]);
  const [customerId, setCustomerId] = useState<string>(
    initialQuote?.customerId ?? WALK_IN
  );
  const [customerName, setCustomerName] = useState(
    initialQuote?.customerName ?? ""
  );
  const [quoteId] = useState(initialQuote?.quoteId);
  const [shipping, setShipping] = useState<ShippingForm>(
    initialQuote
      ? {
          ...EMPTY_SHIPPING,
          shipAddress: initialQuote.shipAddress,
          shipPhone: initialQuote.shipPhone,
          transport: initialQuote.transport,
        }
      : EMPTY_SHIPPING
  );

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
  // ປ້າຍ ⭐ຂາຍດີ: ສະເພາະ Top 8 ຕົວທຳອິດ (ຮຽງຂາຍດີກ່ອນຍັງໃຊ້ hotIds ເຕັມ)
  const hotSet = useMemo(() => new Set(hotIds.slice(0, 8)), [hotIds]);

  // ຂະຫຍາຍແຕ່ລະລາຍການ: ມັດ + ເສັ້ນເສດ (ຖ້າມີ) → ຄິດ subtotal ດ້ວຍສູດດຽວ
  const calcItems = cart.flatMap((l) => {
    const items = [{ qty: l.qty, unitPrice: l.unitPrice }];
    if (isBundleLine(l) && Number(l.extraQty || 0) > 0) {
      items.push({ qty: l.extraQty!, unitPrice: baseUnitOf(l).sellPrice });
    }
    return items;
  });
  const subtotal = computeSubtotal(calcItems);
  const total = computeTotal(subtotal, discount);
  const receivedLak = computeReceivedLak(payLines, rates);
  const change = computeChange(receivedLak, total);
  const shortfall = computeShortfall(receivedLak, total);
  // ນ້ຳໜັກລວມທັງກະຕ່າ (ຄິດຈາກ ນ້ຳໜັກ/ຫົວໜ່ວຍຖານ × ຈຳນວນຖານ)
  const totalWeight = cart.reduce((sum, l) => {
    const p = products.find((x) => x.id === l.productId);
    const theo = p?.weightPerUnit ? baseQtyOf(l, p) * Number(p.weightPerUnit) : 0;
    return sum + (l.weightActual ? Number(l.weightActual) : theo);
  }, 0);

  function addToCart(p: PosProduct, unitId?: string) {
    // ຂອງໝົດ (ສະຕັອກ ≤ 0) → ຂາຍບໍ່ໄດ້
    if (Number(p.stockQty) <= 0) {
      toast.error(`${t.sale.outOfStock}: ${p.name}`);
      return;
    }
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
    // ບລັອກ: ມີສິນຄ້າໝົດ (ສະຕັອກ ≤ 0) ໃນກະຕ່າ → ຂາຍບໍ່ໄດ້
    const oos = cart.find((l) => {
      const p = products.find((x) => x.id === l.productId);
      return p && Number(p.stockQty) <= 0;
    });
    if (oos) return toast.error(`${t.sale.outOfStock}: ${oos.name}`);
    // ເຕືອນ (ບໍ່ບລັອກ) ຖ້າມີລາຍການຂາຍເກີນສະຕັອກ
    const overCount = cart.filter((l) => {
      const p = products.find((x) => x.id === l.productId);
      return p && baseQtyOf(l, p) > Number(p.stockQty);
    }).length;
    if (overCount > 0) toast.warning(`${t.sale.stockWarnTitle} (${overCount})`);
    setPayLines([NEW_PAY_LINE]);
    setPayOpen(true);
  }

  function setPayLine(i: number, patch: Partial<PayLine>) {
    setPayLines((lines) =>
      lines.map((l, j) => (j === i ? { ...l, ...patch } : l))
    );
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
      // ມັດ + ເສັ້ນເສດ → ແຍກເປັນ 2 ລາຍการ (ໃຫ້ບິນ/ພິມ ສະແດງມັດ-ເສັ້ນ ຖືກຕ້ອງ)
      items: cart.flatMap((l) => {
        const main = {
          productId: l.productId,
          unitId: l.unitId,
          qty: l.qty,
          unitPrice: l.unitPrice,
          weightActual: l.weightActual || undefined,
        };
        if (isBundleLine(l) && Number(l.extraQty || 0) > 0) {
          return [
            main,
            {
              productId: l.productId,
              unitId: baseUnitOf(l).unitId,
              qty: l.extraQty!,
              unitPrice: baseUnitOf(l).sellPrice,
              weightActual: undefined,
            },
          ];
        }
        return [main];
      }),
      payments: payLines
        .filter((l) => Number(l.amount) > 0)
        .map((l) => ({
          method: l.method,
          currency: l.currency,
          amountReceived: l.amount,
        })),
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
    <div className="flex h-[calc(100dvh-9.5rem)] flex-col gap-3 md:h-[calc(100vh-8rem)] md:flex-row">
      {/* ຊ້າຍ: ຄົ້ນຫາ + ລາຍການສິນຄ້າ */}
      <div className="@container flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            className="pl-8"
            placeholder={t.sale.scanOrSearch}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSearchEnter();
                setSearchOpen(false);
              } else if (e.key === "Escape") {
                setSearchOpen(false);
              }
            }}
            autoFocus
          />
          {/* Dropdown ຜົນຄົ້ນຫາ — ກົດເລືອກສິນຄ້າໄດ້ໄວ (ຄົງກາຣ໌ດໄວ້ດ້ານລຸ່ມ) */}
          {searchOpen && query.trim() && filtered.length > 0 && (
            <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-lg border bg-popover p-1 shadow-md">
              {filtered.slice(0, 10).map((p) => {
                const st = Number(p.stockQty);
                const min = Number(p.minStock || 0);
                const dot =
                  st <= 0
                    ? "bg-destructive"
                    : st <= min
                      ? "bg-amber-500"
                      : "bg-green-500";
                const out = st <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={out}
                    // onMouseDown = ເຮັດກ່ອນ blur → ເລືອກໄດ້ກ່ອນ dropdown ປິດ
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (out) return; // ຂອງໝົດ → ກົດບໍ່ໄດ້ (ບໍ່ເດ້ງ error)
                      addToCart(p);
                      setQuery("");
                      setSearchOpen(false);
                    }}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
                      out ? "cursor-not-allowed opacity-50" : "hover:bg-accent"
                    }`}
                  >
                    <ProductThumb
                      src={p.image}
                      className="size-8 shrink-0 rounded"
                      iconCls="size-4"
                    />
                    <span className={`size-1.5 shrink-0 rounded-full ${dot}`} />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {out ? (
                      <span className="shrink-0 text-xs font-medium text-destructive">
                        {t.sale.outOfStockShort}
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {formatQty(p.stockQty)} {p.baseUnit.name}
                      </span>
                    )}
                    <span className="shrink-0 text-sm font-medium tabular-nums">
                      {formatMoney(p.sellPrice)} ₭
                    </span>
                  </button>
                );
              })}
            </div>
          )}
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

        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto @2xl:grid-cols-3 @4xl:grid-cols-4">
          {filtered.map((p) => {
            const stock = Number(p.stockQty);
            const min = Number(p.minStock || 0);
            const state = stock <= 0 ? "out" : stock <= min ? "low" : "ok";
            const dotCls =
              state === "out"
                ? "bg-destructive"
                : state === "low"
                  ? "bg-amber-500"
                  : "bg-green-500";
            const stockTextCls =
              state === "out"
                ? "text-destructive"
                : state === "low"
                  ? "text-amber-600 dark:text-amber-500"
                  : "text-green-600 dark:text-green-500";
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => addToCart(p)}
                disabled={stock <= 0}
                className={`flex flex-col rounded-lg border bg-card p-2.5 text-left transition-colors ${
                  stock <= 0
                    ? "cursor-not-allowed opacity-60"
                    : "hover:bg-accent"
                }`}
              >
                {/* ຮູບ (ຫຼື placeholder) + ປ້າຍ ⭐ຂາຍດີ / ໝົດ ວາງທັບມຸມ */}
                <div className="relative mb-2">
                  <ProductThumb
                    src={p.image}
                    className="h-24 w-full rounded"
                    iconCls="size-8"
                  />
                  {/* ໝົດ ສຳຄັນກວ່າ → ຖ້າໝົດ ບໍ່ຕ້ອງໂຊວ໌ ⭐ (ກັນປ້າຍຊ້ອນກັນ) */}
                  {state === "out" ? (
                    <span className="absolute left-1 top-1 rounded bg-destructive px-1.5 py-0.5 text-[10px] font-semibold text-white shadow">
                      ໝົດ
                    </span>
                  ) : (
                    hotSet.has(p.id) && (
                      <span className="absolute left-1 top-1 rounded bg-amber-500 px-1 py-0.5 text-[10px] font-semibold text-white shadow">
                        ⭐ ຂາຍດີ
                      </span>
                    )
                  )}
                </div>
                <div className="line-clamp-2 text-sm font-medium leading-snug">
                  {p.name}
                </div>
                {p.description && (
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                    {p.description}
                  </div>
                )}
                <div
                  className={`mt-1.5 flex items-center gap-1 text-xs font-medium ${stockTextCls}`}
                >
                  <span className={`size-1.5 shrink-0 rounded-full ${dotCls}`} />
                  {/* ໝົດ → ໂຊວ໌ "ໝົດ" ບໍ່ໂຊວ໌ຕົວເລກຕິດລົບ (ເຂົ້າໃຈງ່າຍ) */}
                  {state === "out" ? (
                    <span>{t.sale.outOfStockShort}</span>
                  ) : (
                    <>
                      <span className="tabular-nums">
                        {formatQty(p.stockQty)}
                      </span>
                      {p.baseUnit.name}
                    </>
                  )}
                </div>
                <div className="mt-1 whitespace-nowrap text-sm font-bold tabular-nums">
                  {formatMoney(p.sellPrice)} ₭
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full py-8 text-center text-sm text-muted-foreground">
              {t.noData}
            </div>
          )}
        </div>
      </div>

      {/* ຂວາ: ກະຕ່າ — ຈໍນ້ອຍ: ຢູ່ລຸ່ມ (ສູງບໍ່ເກີນເຄິ່ງຈໍ), md ຂຶ້ນໄປ: ຕິດຂວາ ກວ້າງຄົງທີ່ */}
      <Card className="flex max-h-[45dvh] min-h-0 flex-col md:max-h-none md:w-96 md:shrink-0">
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
            {cart.map((l, i) => {
              // ເຕືອນເມື່ອຈຳນວນຂາຍ > ສະຕັອກຄົງເຫຼືອ (ຍັງຂາຍໄດ້ — ສະຕັອກຈະຕິດລົບ)
              const prod = products.find((x) => x.id === l.productId);
              const overStock =
                !!prod && baseQtyOf(l, prod) > Number(prod.stockQty);
              const lineWeight =
                prod?.weightPerUnit
                  ? baseQtyOf(l, prod) * Number(prod.weightPerUnit)
                  : 0;
              return (
              <div key={`${l.productId}-${l.unitId}`} className="rounded-lg border p-2">
                <div className="flex items-start gap-2">
                  <ProductThumb
                    src={prod?.image ?? null}
                    className="size-9 shrink-0 rounded"
                    iconCls="size-4"
                  />
                  <div className="min-w-0 flex-1 text-sm font-medium">
                    {l.name}
                  </div>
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
                {l.unitOptions.length > 1 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {l.unitOptions.map((u) => (
                      <button
                        key={u.unitId}
                        type="button"
                        onClick={() =>
                          setLine(i, {
                            unitId: u.unitId,
                            unitName: u.name,
                            unitPrice: u.sellPrice,
                            // ກັບມາຫົວໜ່ວຍຖານ → ລ້າງເສັ້ນເສດ
                            ...(u.unitId === baseUnitOf(l).unitId
                              ? { extraQty: "" }
                              : {}),
                          })
                        }
                        className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                          u.unitId === l.unitId
                            ? "border-transparent bg-primary/10 font-medium text-primary"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {u.name}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">
                      {t.sale.qty} ({l.unitName})
                    </span>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      className="h-8"
                      value={l.qty}
                      onChange={(e) => setLine(i, { qty: e.target.value })}
                    />
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">
                      {t.sale.unitPrice}
                    </span>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      className="h-8"
                      value={l.unitPrice}
                      onChange={(e) => setLine(i, { unitPrice: e.target.value })}
                    />
                  </div>
                </div>
                {/* ຂາຍເປັນມັດ → ເພີ່ມ "ເສັ້ນເສດ" ໃນບັນທັດດຽວກັນ */}
                {isBundleLine(l) && (
                  <div className="mt-1.5 flex items-end gap-2">
                    <div className="w-24 space-y-0.5">
                      <span className="text-[11px] text-muted-foreground">
                        + {t.sale.loosePieces} ({baseUnitOf(l).name})
                      </span>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        className="h-8"
                        placeholder="0"
                        value={l.extraQty ?? ""}
                        onChange={(e) => setLine(i, { extraQty: e.target.value })}
                      />
                    </div>
                    {prod && (
                      <span className="pb-1.5 text-[11px] text-muted-foreground">
                        = {formatQty(baseQtyOf(l, prod))} {prod.baseUnit.name}
                      </span>
                    )}
                  </div>
                )}
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    ນ້ຳໜັກ (ກກ.)
                  </span>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    className="h-7 w-24 text-right text-xs"
                    placeholder={lineWeight > 0 ? formatQty(lineWeight) : "—"}
                    value={l.weightActual ?? ""}
                    onChange={(e) => setLine(i, { weightActual: e.target.value })}
                  />
                  <span className="ml-auto text-sm font-medium">
                    {formatMoney(lineTotal(l))} ₭
                  </span>
                </div>
                {overStock && prod && (
                  <div className="mt-1 text-right text-xs font-medium text-amber-600 dark:text-amber-500">
                    ⚠️ {t.sale.stockNotEnough} {formatQty(prod.stockQty)}{" "}
                    {prod.baseUnit.name}
                  </div>
                )}
              </div>
              );
            })}
          </div>
          <Separator />
          <div className="space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t.sale.subtotal}</span>
              <span>{formatMoney(subtotal)} ₭</span>
            </div>
            {totalWeight > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{t.doc.weightTotal}</span>
                <span>{formatQty(totalWeight)} ກກ.</span>
              </div>
            )}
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
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t.sale.payment} — {formatMoney(total)} ₭
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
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
              {shortfall > 0 && customerId === WALK_IN && (
                <p className="text-xs text-destructive">
                  ຮັບເງິນບໍ່ຄົບຍອດ = ຕິດໜີ້ — ຕ້ອງເລືອກລູກຄ້າ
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
              <div className="grid gap-2 sm:grid-cols-2">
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
                <div className="space-y-1">
                  <Label className="text-xs">{t.sale.deliveryDate}</Label>
                  <Input
                    type="date"
                    value={shipping.deliveryDate}
                    onChange={(e) =>
                      setShipping({ ...shipping, deliveryDate: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>

            {/* ຊ່ອງທາງຊຳລະ — ຮັບໄດ້ຫຼາຍຊ່ອງທາງ (ສົດ+ໂອນ, ຄົນລະສະກຸນໄດ້) */}
            <div className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <Label>{t.sale.payment}</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={payLines.length >= 4}
                  onClick={() =>
                    setPayLines((lines) => [
                      ...lines,
                      { ...NEW_PAY_LINE, method: "TRANSFER" },
                    ])
                  }
                >
                  <Plus className="size-3" />
                  {t.sale.addPayment}
                </Button>
              </div>
              {payLines.map((l, i) => (
                <div key={i} className="grid grid-cols-[6.5rem_6.5rem_1fr_auto] items-center gap-1.5">
                  <Select
                    value={l.method}
                    onValueChange={(v) =>
                      setPayLine(i, { method: v as PayLine["method"] })
                    }
                  >
                    <SelectTrigger size="sm" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CASH">{t.sale.cash}</SelectItem>
                      <SelectItem value="TRANSFER">{t.sale.transfer}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select
                    value={l.currency}
                    onValueChange={(v) =>
                      setPayLine(i, { currency: v as CurrencyCode })
                    }
                  >
                    <SelectTrigger size="sm" className="w-full">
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
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    className="h-8"
                    placeholder={t.sale.received}
                    value={l.amount}
                    onChange={(e) => setPayLine(i, { amount: e.target.value })}
                    autoFocus={i === 0}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={payLines.length <= 1}
                    onClick={() =>
                      setPayLines((lines) => lines.filter((_, j) => j !== i))
                    }
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="space-y-1 rounded-lg bg-muted p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t.sale.receivedTotal}</span>
                <span>{formatMoney(receivedLak)} ₭</span>
              </div>
              <div className="flex justify-between font-medium">
                <span>{t.sale.change}</span>
                <span>{formatMoney(change)} ₭</span>
              </div>
              {shortfall > 0 && (
                <div className="flex justify-between font-medium text-destructive">
                  <span>{t.sale.remainDebt}</span>
                  <span>{formatMoney(shortfall)} ₭</span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPayOpen(false)}>
                {t.cancel}
              </Button>
              <Button
                disabled={pending || (shortfall > 0 && customerId === WALK_IN)}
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
