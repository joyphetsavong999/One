"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { shortageMessage } from "@one/domain/sales/stock-check";
import { discountPctOf } from "@one/domain/sales/price-review";
import { Archive, Package, PauseCircle, Plus, Printer, Search, Settings2, ShoppingCart, Trash2, X } from "lucide-react";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  lastSaleSnapshot,
  parseLastSale,
  parsePrefs,
  prefsSnapshot,
  printSale,
  saveLastSale,
  savePrefs,
  subscribePrintStore,
  type PosPaper,
} from "@/modules/retail/lib/print-frame";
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
import { holdBill, resumeHeldBill } from "@/modules/retail/actions/held";
import { HeldBillsDialog, type ResumeMode } from "@/modules/retail/components/held-bills-dialog";
import { CustomerPicker } from "@/components/shared/customer-picker";
import { addPosCustomer } from "@/modules/retail/actions/customers";
import {
  EMPTY_SHIPPING,
  WALK_IN,
  basePriceFor,
  baseQtyOf,
  cartShortages,
  baseUnitOf,
  isBundleLine,
  lineTotal,
  restoreCart,
  toHeldPayload,
  unitPriceFor,
  retailTierOf,
  type CartLine,
  type CustomerOption,
  type PosProduct,
  type ShippingForm,
  type Tier,
} from "@/modules/retail/lib/pos-cart";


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


type PayLine = {
  method: "CASH" | "TRANSFER";
  currency: CurrencyCode;
  amount: string;
};

const NEW_PAY_LINE: PayLine = { method: "CASH", currency: "LAK", amount: "" };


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


/** ⚙ ຕັ້ງຄ່າການພິມຂອງເຄື່ອງນີ້: ເຈ້ຍ 80mm / A4 + ພິມອັດຕະໂນມັດຫຼັງຂາຍ */
function PrintSettings({
  paper,
  auto,
  onChange,
}: {
  paper: PosPaper;
  auto: boolean;
  onChange: (p: { paper?: PosPaper; auto?: boolean }) => void;
}) {
  const t = useT();
  const p = t.posPrint;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon-sm" aria-label={p.settings} title={p.settings}>
          <Settings2 className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-3">
        <div className="text-sm font-medium">{p.settings}</div>
        <div className="space-y-1.5">
          <div className="text-xs text-muted-foreground">{p.paper}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(["receipt", "invoice"] as const).map((v) => (
              <Button
                key={v}
                type="button"
                size="sm"
                variant={paper === v ? "default" : "outline"}
                aria-pressed={paper === v}
                onClick={() => onChange({ paper: v })}
              >
                {v === "receipt" ? p.receipt : p.invoice}
              </Button>
            ))}
          </div>
        </div>
        <label className="flex items-center justify-between gap-2 text-sm">
          {p.auto}
          <Switch checked={auto} onCheckedChange={(v) => onChange({ auto: v === true })} aria-label={p.auto} />
        </label>
        <p className="text-xs text-muted-foreground">{p.autoHint}</p>
      </PopoverContent>
    </Popover>
  );
}

export function PosClient({
  products,
  categories,
  customers,
  rates,
  hotIds = [],
  initialQuote,
  heldCount: initialHeldCount = 0,
  currentUserId,
  shiftId,
  maxDiscountPct = 5,
  quoteBlocked = false,
  canManage = false,
}: {
  products: PosProduct[];
  categories: { id: string; name: string }[];
  customers: CustomerOption[];
  rates: { THB: number; USD: number };
  hotIds?: string[];
  initialQuote?: InitialQuote | null;
  /** ຈຳນວນບິນທີ່ພັກໄວ້ (ທັງຮ້ານ) ຕອນໂຫຼດໜ້າ */
  heldCount?: number;
  currentUserId: string;
  /** ກະທີ່ເປີດຢູ່ — ປຸ່ມ "ບິນລ່າສຸດ" ສະແດງສະເພາະບິນຂອງກະນີ້ */
  shiftId: string;
  /** ສ່ວນຫຼຸດລວມສູງສຸດ (%) ທີ່ແຄຊເຊຍໃຫ້ໄດ້ (ຕັ້ງຄ່າຮ້ານ) */
  maxDiscountPct?: number;
  /** ເປີດໃບສະເໜີຂອງລູກຄ້າໂຄງການ → ບໍ່ໂຫຼດເຂົ້າກະຕ່າ ແລະແຈ້ງ */
  quoteBlocked?: boolean;
  /** ສິດ MANAGE ໃນແອັບຂາຍໜ້າຮ້ານ — ລຶບບິນທີ່ຄົນອື່ນພັກໄດ້ */
  canManage?: boolean;
}) {
  const t = useT();
  // ລູກຄ້າທີ່ເພີ່ມຈາກ POS (ສະແດງທັນທີ ກ່ອນໜ້າ refresh) — ລວມກັບລາຍການຈາກ server ບໍ່ໃຫ້ຊ້ຳ
  const [addedCustomers, setAddedCustomers] = useState<CustomerOption[]>([]);
  const allCustomers = useMemo(
    () => [...customers.filter((c) => !addedCustomers.some((a) => a.id === c.id)), ...addedCustomers],
    [customers, addedCustomers]
  );
  // ຕັ້ງຄ່າການພິມ + ບິນລ່າສຸດ: ເກັບໃນ browser ຂອງເຄື່ອງນີ້ (server render = ຄ່າເລີ່ມຕົ້ນ)
  const printPrefs = parsePrefs(useSyncExternalStore(subscribePrintStore, prefsSnapshot, () => null));
  const lastSaleRaw = parseLastSale(
    useSyncExternalStore(subscribePrintStore, () => lastSaleSnapshot(currentUserId), () => null)
  );
  const lastSale = lastSaleRaw && lastSaleRaw.shiftId === shiftId ? lastSaleRaw : null;
  const router = useRouter();
  // ໃບສະເໜີຂອງລູກຄ້າໂຄງການ ຂາຍໜ້າຮ້ານບໍ່ໄດ້ — ແຈ້ງຄັ້ງດຽວຕອນເປີດໜ້າ
  useEffect(() => {
    if (quoteBlocked) toast.error(t.wsQuote.projectBlocked, { duration: 10000 });
  }, [quoteBlocked, t.wsQuote.projectBlocked]);
  const [oversell, setOversell] = useState(false); // ຜູ້ຈັດການໝາຍອະນຸຍາດຂາຍເກີນສະຕັອກ
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false); // ເປີດ dropdown ຜົນຄົ້ນຫາ
  const [categoryId, setCategoryId] = useState(""); // "" = ທຸກໝວດ
  const [cart, setCart] = useState<CartLine[]>(initialQuote?.cart ?? []);
  // ສິນຄ້າທີ່ເກີນສະຕັອກພ້ອມຂາຍ (ລວມທຸກແຖວ) — ແຄຊເຊຍຖືກບລັອກ, ຜູ້ຈັດການຕ້ອງໝາຍອະນຸຍາດ
  const shorts = useMemo(() => cartShortages(cart, products), [cart, products]);
  const shortIds = new Set(shorts.map((x) => x.productId));
  const payShorts = canManage ? shorts : [];
  const [discount, setDiscount] = useState(initialQuote?.discount ?? "");
  // ສ່ວນຫຼຸດທ້າຍບິນ: ໃສ່ເປັນກີບ ຫຼື % (ແປງເປັນກີບຕາມຍອດຮວມຍ່ອຍປັດຈຸບັນ)
  const [discMode, setDiscMode] = useState<"amount" | "pct">("amount");
  const [discPct, setDiscPct] = useState("");
  // ຜູ້ຈັດການອະນຸຍາດລາຄາ / ສ່ວນຫຼຸດ + ບັນຫາທີ່ server ບອກ (ເຊັ່ນ ຕ່ຳກວ່າຕົ້ນທຶນ)
  const [priceOk, setPriceOk] = useState(false);
  const [priceIssueMsg, setPriceIssueMsg] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [payLines, setPayLines] = useState<PayLine[]>([NEW_PAY_LINE]);
  const [customerId, setCustomerId] = useState<string>(
    initialQuote?.customerId ?? WALK_IN
  );
  const [customerName, setCustomerName] = useState(
    initialQuote?.customerName ?? ""
  );
  const [quoteId, setQuoteId] = useState(initialQuote?.quoteId);
  // ບິນທີ່ພັກ: ຈຳນວນເທິງປຸ່ມ + dialog ພັກ / ລາຍການ
  const [heldCount, setHeldCount] = useState(initialHeldCount);
  const [holdOpen, setHoldOpen] = useState(false);
  const [holdLabel, setHoldLabel] = useState("");
  const [heldOpen, setHeldOpen] = useState(false);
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

  // ໜ້າຮ້ານບໍ່ຂາຍລາຄາໂຄງການ: ລູກຄ້າໂຄງການ = ລາຄາຂາຍຍ່ອຍ
  const tier: Tier = retailTierOf(allCustomers.find((c) => c.id === customerId)?.priceTier);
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
  const discountAmount = discMode === "pct" ? String(Math.round((subtotal * Number(discPct || 0)) / 100)) : discount;
  const total = computeTotal(subtotal, discountAmount);
  // ສ່ວນຫຼຸດລວມ (%) ທຽບລາຄາປົກກະຕິຕາມລະດັບລູກຄ້າ — ບິນຈາກໃບສະເໜີ ໃຫ້ server ກວດກັບລາຄາໃນໃບສະເໜີ
  const listTotal = cart.reduce((sum, l) => {
    const list = Number(l.unitOptions.find((u) => u.unitId === l.unitId)?.sellPrice ?? l.unitPrice);
    const extra = isBundleLine(l) ? Number(l.extraQty || 0) * Number(baseUnitOf(l).sellPrice || 0) : 0;
    return sum + Number(l.qty || 0) * list + extra;
  }, 0);
  const discountPct = quoteId ? 0 : discountPctOf(listTotal, total);
  const overDiscount = !quoteId && cart.length > 0 && discountPct > maxDiscountPct + 1e-9;
  const needPriceApproval = canManage && (overDiscount || !!priceIssueMsg);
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
    // ຂອງໝົດ: ແຄຊເຊຍເພີ່ມບໍ່ໄດ້ · ຜູ້ຈັດການເພີ່ມໄດ້ (ຕ້ອງໝາຍອະນຸຍາດຕອນຈ່າຍເງິນ)
    if (Number(p.stockQty) <= 0 && !canManage) {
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
    // ແກ້ລາຄາ / ຫົວໜ່ວຍ → ລ້າງປ້າຍ "ລາຄາປ່ຽນ" (ແຄຊເຊຍກວດແລ້ວ)
    const clear = "unitPrice" in patch ? { priceChanged: false } : {};
    setCart((lines) => lines.map((l, j) => (j === i ? { ...l, ...patch, ...clear } : l)));
  }

  /** ລ້າງການຂາຍປັດຈຸບັນ (ຫຼັງຂາຍສຳເລັດ / ພັກບິນ / ແທນທີ່ດ້ວຍບິນທີ່ພັກ) */
  function resetSale() {
    setCart([]);
    setDiscount("");
    setDiscMode("amount");
    setDiscPct("");
    setCustomerId(WALK_IN);
    setCustomerName("");
    setShipping(EMPTY_SHIPPING);
    // ກະຕ່າມາຈາກໃບສະເໜີ → ລຶບ ?quote= ອອກຈາກ URL ບໍ່ໃຫ້ refresh ແລ້ວໂຫຼດໃບສະເໜີຊ້ຳ
    if (quoteId) window.history.replaceState(null, "", "/retail/pos");
    setQuoteId(undefined);
  }

  /** ຊື່ລູກຄ້າທີ່ສະແດງ (ລູກຄ້າໃນລະບົບ ຫຼືພິມເອງ) */
  const customerLabel =
    customerId === WALK_IN ? customerName.trim() : (allCustomers.find((c) => c.id === customerId)?.name ?? "");

  /** ພັກກະຕ່າປັດຈຸບັນ → server. true = ສຳເລັດ (ກະຕ່າຖືກລ້າງ) */
  async function holdCurrent(label: string): Promise<boolean> {
    if (cart.length === 0) {
      toast.error(t.held.emptyCart);
      return false;
    }
    const res = await holdBill({
      label: label.trim() || undefined,
      customerName: customerLabel || undefined,
      total: Math.max(total, 0),
      payload: toHeldPayload({ cart, customerId, customerName, discount: discountAmount, shipping, quoteId }),
    });
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    resetSale();
    setHeldCount((n) => n + 1);
    toast.success(t.held.heldOk);
    return true;
  }

  function openHold() {
    if (cart.length === 0) return toast.error(t.held.emptyCart);
    setHoldLabel(customerLabel);
    setHoldOpen(true);
  }

  /** ເອີ້ນບິນທີ່ພັກຄືນເຂົ້າກະຕ່າ (holdFirst = ພັກກະຕ່າປັດຈຸບັນກ່ອນ) */
  async function resumeBill(id: string, mode: ResumeMode): Promise<boolean> {
    if (mode === "holdFirst" && cart.length > 0 && !(await holdCurrent(customerLabel))) return false;
    const res = await resumeHeldBill(id);
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    const r = restoreCart(res.payload, products, allCustomers);
    if (quoteId && quoteId !== r.quoteId) window.history.replaceState(null, "", "/retail/pos");
    setCart(r.cart);
    setCustomerId(r.customerId);
    setCustomerName(r.customerName);
    setDiscount(r.discount);
    setDiscMode("amount");
    setShipping(r.shipping);
    setQuoteId(r.quoteId);
    setHeldCount((n) => Math.max(n - 1, 0));
    const notes = [
      r.dropped > 0 ? t.held.dropped.replace("{n}", String(r.dropped)) : "",
      r.priceChanged > 0 ? t.held.priceChangedCount.replace("{n}", String(r.priceChanged)) : "",
      r.customerMissing ? t.held.customerMissing : "",
    ].filter(Boolean);
    if (notes.length > 0) toast.warning(`${t.held.resumed} · ${notes.join(" · ")}`, { duration: 8000 });
    else toast.success(t.held.resumed);
    searchRef.current?.focus();
    return true;
  }

  function openPay() {
    if (cart.length === 0) return toast.error(t.sale.empty);
    // ບລັອກ: ມີສິນຄ້າໝົດ (ສະຕັອກ ≤ 0) ໃນກະຕ່າ → ຂາຍບໍ່ໄດ້
    const oos = cart.find((l) => {
      const p = products.find((x) => x.id === l.productId);
      return p && Number(p.stockQty) <= 0;
    });
    if (oos && !canManage) return toast.error(`${t.sale.outOfStock}: ${oos.name}`);
    // ເກີນສະຕັອກພ້ອມຂາຍ: ແຄຊເຊຍຂາຍບໍ່ໄດ້ · ຜູ້ຈັດການຕ້ອງໝາຍອະນຸຍາດໃນໜ້າຈ່າຍເງິນ
    const shorts = cartShortages(cart, products);
    if (shorts.length > 0 && !canManage) {
      return toast.error(`${shortageMessage(shorts)} · ${t.sale.askManager}`, { duration: 8000 });
    }
    // ສ່ວນຫຼຸດເກີນ % ທີ່ຕັ້ງໄວ້: ແຄຊເຊຍຂາຍບໍ່ໄດ້ · ຜູ້ຈັດການຕ້ອງໝາຍອະນຸຍາດໃນໜ້າຈ່າຍເງິນ
    if (overDiscount && !canManage) {
      return toast.error(`${t.posPrice.over.replace("{pct}", String(discountPct)).replace("{max}", String(maxDiscountPct))} · ${t.sale.askManager}`, { duration: 8000 });
    }
    setOversell(false);
    setPriceOk(false);
    setPriceIssueMsg(null);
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
    const c = allCustomers.find((x) => x.id === id);
    setShipping((s) => ({
      ...s,
      shipAddress: c?.address ?? "",
      shipPhone: c?.phone ?? "",
    }));
    const newTier: Tier = retailTierOf(c?.priceTier);
    setCart((lines) =>
      lines.map((l) => {
        const p = products.find((x) => x.id === l.productId);
        if (!p) return l;
        return {
          ...l,
          priceChanged: false,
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
      discount: discountAmount || 0,
      allowPriceOverride: priceOk || undefined,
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
      allowOversell: oversell || undefined,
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
        saveLastSale(currentUserId, { id: res.id, code: res.code, shiftId });
        const paper = printPrefs.paper;
        if (printPrefs.auto) printSale(res.id, paper);
        toast.success(
          `${t.saveSuccess} — ${res.code}` +
            (res.changeLak > 0
              ? ` | ${t.sale.change}: ${formatMoney(res.changeLak)} ₭`
              : ""),
          {
            duration: 10000,
            action: { label: `🖨 ${t.posPrint.print}`, onClick: () => printSale(res.id, paper) },
          }
        );
        resetSale();
        setPayOpen(false);
        searchRef.current?.focus();
      } else {
        toast.error(res.error, { duration: 8000 });
        // ສະຕັອກປ່ຽນລະຫວ່າງຂາຍ (ຄົນອື່ນຂາຍໄປກ່ອນ) → ໂຫຼດສະຕັອກໃໝ່
        if (res.shortages?.length) router.refresh();
        // ລາຄາ / ສ່ວນຫຼຸດ (ເຊັ່ນ ຕ່ຳກວ່າຕົ້ນທຶນ ທີ່ໜ້າເວັບບໍ່ຮູ້): ຜູ້ຈັດການໝາຍອະນຸຍາດ ແລ້ວກົດອີກຄັ້ງ
        if (res.priceIssue) {
          if (canManage) {
            setPriceIssueMsg(res.error);
            setPriceOk(false);
          } else toast.error(t.sale.askManager);
        }
      }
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
                const out = st <= 0 && !canManage;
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
                    {st <= 0 ? (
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
                disabled={stock <= 0 && !canManage}
                className={`flex flex-col rounded-lg border bg-card p-2.5 text-left transition-colors ${
                  stock <= 0 && !canManage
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
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <ShoppingCart className="size-4" />
            {t.sale.cart}
            <span className="text-sm text-muted-foreground">{cart.length}</span>
            <div className="ml-auto flex gap-1">
              <Button variant="outline" size="sm" disabled={cart.length === 0 || pending} onClick={openHold}>
                <PauseCircle className="size-3.5" />
                {t.held.hold}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setHeldOpen(true)}>
                <Archive className="size-3.5" />
                {heldCount > 0 ? `${t.held.heldBills} (${heldCount})` : t.held.heldBills}
              </Button>
              <PrintSettings
                paper={printPrefs.paper}
                auto={printPrefs.auto}
                onChange={(p) => savePrefs({ ...printPrefs, ...p })}
              />
            </div>
          </div>
          {lastSale && (
            <Button
              variant="secondary"
              size="sm"
              className="justify-start"
              onClick={() => {
                toast.info(t.posPrint.printing.replace("{code}", lastSale.code));
                printSale(lastSale.id, printPrefs.paper);
              }}
            >
              <Printer className="size-3.5" />
              {t.posPrint.lastBill.replace("{code}", lastSale.code)}
            </Button>
          )}
          <Separator />
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {cart.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {t.sale.empty}
              </div>
            )}
            {cart.map((l, i) => {
              // ເຕືອນເມື່ອຈຳນວນຂາຍ (ລວມທຸກແຖວຂອງສິນຄ້ານີ້) > ສະຕັອກພ້ອມຂາຍ
              const prod = products.find((x) => x.id === l.productId);
              const overStock = shortIds.has(l.productId);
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
                    {l.priceChanged && (
                      <div className="text-[11px] font-normal text-amber-600">
                        {t.held.priceChanged.replace(
                          "{price}",
                          formatMoney(l.unitOptions.find((u) => u.unitId === l.unitId)?.sellPrice ?? "0")
                        )}
                      </div>
                    )}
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
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  min={0}
                  max={discMode === "pct" ? 100 : undefined}
                  step="any"
                  aria-label={t.sale.discount}
                  className="h-8 w-24 text-right"
                  value={discMode === "pct" ? discPct : discount}
                  onChange={(e) => (discMode === "pct" ? setDiscPct(e.target.value) : setDiscount(e.target.value))}
                />
                <div className="flex overflow-hidden rounded-md border text-xs">
                  {(["amount", "pct"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={discMode === m}
                      className={`px-2 py-1 ${discMode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                      onClick={() => {
                        if (m === discMode) return;
                        // ສະຫຼັບແລ້ວຄົງຍອດເງິນເທົ່າເກົ່າ
                        if (m === "pct") setDiscPct(subtotal > 0 ? String(Math.round((Number(discount || 0) / subtotal) * 10000) / 100) : "");
                        else setDiscount(discountAmount === "0" ? "" : discountAmount);
                        setDiscMode(m);
                      }}
                    >
                      {m === "amount" ? "₭" : "%"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {discMode === "pct" && Number(discountAmount) > 0 && (
              <div className="text-right text-xs text-muted-foreground">= {formatMoney(discountAmount)} ₭</div>
            )}
            {discountPct > 0 && (
              <div className={`flex items-center justify-between text-xs ${overDiscount ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
                <span>{t.posPrice.totalDiscount}</span>
                <span>
                  {discountPct}%{overDiscount ? ` · ⚠️ ${t.posPrice.overShort.replace("{max}", String(maxDiscountPct))}` : ""}
                </span>
              </div>
            )}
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
              <CustomerPicker
                customers={allCustomers}
                value={customerId}
                onSelect={selectCustomer}
                onCreate={addPosCustomer}
                onCreated={(c) => setAddedCustomers((list) => [...list.filter((x) => x.id !== c.id), c])}
              />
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

            {/* ລາຄາ / ສ່ວນຫຼຸດເກີນທີ່ແຄຊເຊຍໃຫ້ໄດ້ ຫຼືຕ່ຳກວ່າຕົ້ນທຶນ (ສະເພາະຜູ້ຈັດການ) → ໝາຍອະນຸຍາດ */}
            {needPriceApproval && (
              <div className="space-y-2 rounded-md border border-amber-500/60 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
                <p className="font-medium text-amber-800 dark:text-amber-300">
                  ⚠️ {priceIssueMsg ?? t.posPrice.over.replace("{pct}", String(discountPct)).replace("{max}", String(maxDiscountPct))}
                </p>
                <label className="flex items-start gap-2">
                  <Checkbox checked={priceOk} onCheckedChange={(v) => setPriceOk(v === true)} className="mt-0.5" />
                  <span>{t.posPrice.allow}</span>
                </label>
              </div>
            )}

            {/* ເກີນສະຕັອກພ້ອມຂາຍ (ສະເພາະຜູ້ຈັດການເຫັນ) → ຕ້ອງໝາຍອະນຸຍາດກ່ອນຢືນຢັນ */}
            {payShorts.length > 0 && (
              <div className="space-y-2 rounded-md border border-amber-500/60 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
                <p className="font-medium text-amber-800 dark:text-amber-300">⚠️ {shortageMessage(payShorts)}</p>
                <label className="flex items-start gap-2">
                  <Checkbox checked={oversell} onCheckedChange={(v) => setOversell(v === true)} className="mt-0.5" />
                  <span>{t.sale.oversellAllow}</span>
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPayOpen(false)}>
                {t.cancel}
              </Button>
              <Button
                disabled={pending || (shortfall > 0 && customerId === WALK_IN) || (payShorts.length > 0 && !oversell) || (needPriceApproval && !priceOk)}
                onClick={submit}
              >
                {t.confirm}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ພັກບິນ: ໃສ່ຊື່ສັ້ນໃຫ້ຈື່ໄດ້ (ເຕີມຊື່ລູກຄ້າໃຫ້) */}
      <Dialog open={holdOpen} onOpenChange={setHoldOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.held.hold}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                if (await holdCurrent(holdLabel)) {
                  setHoldOpen(false);
                  searchRef.current?.focus();
                }
              });
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="hold-label">{t.held.label}</Label>
              <Input
                id="hold-label"
                autoFocus
                maxLength={60}
                value={holdLabel}
                placeholder={t.held.labelHint}
                onChange={(e) => setHoldLabel(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{t.held.items.replace("{n}", String(cart.length))}</span>
              <span className="font-semibold tabular-nums text-foreground">{formatMoney(total)} ₭</span>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setHoldOpen(false)}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                <PauseCircle className="size-4" />
                {t.held.hold}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {heldOpen && (
        <HeldBillsDialog
          open
          onOpenChange={setHeldOpen}
          currentUserId={currentUserId}
          canManage={canManage}
          cartEmpty={cart.length === 0}
          onResume={resumeBill}
          onCount={setHeldCount}
        />
      )}
    </div>
  );
}
