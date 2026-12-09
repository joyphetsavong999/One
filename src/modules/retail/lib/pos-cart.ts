import type { HeldPayload } from "@one/domain/retail/held";

// ກະຕ່າຂອງ POS: type, ສູດລາຄາຕາມລະດັບ ແລະການແປງກະຕ່າ ↔ ບິນທີ່ພັກ (pure — ທົດສອບໄດ້)

export type Tier = "RETAIL" | "WHOLESALE_CASH" | "WHOLESALE_CREDIT" | "PROJECT";

export type PosProduct = {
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

export type CustomerOption = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  priceTier: Tier;
};

/** ລາຄາ/ຫົວໜ່ວຍຖານ ຕາມລະດັບລາຄາ (ບໍ່ຕັ້ງລະດັບນັ້ນ = ໃຊ້ຂາຍຍ່ອຍ) */
export function basePriceFor(p: PosProduct, tier: Tier): string {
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
export function unitPriceFor(p: PosProduct, unitId: string, tier: Tier): string {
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

export type ShippingForm = {
  shipAddress: string;
  shipPhone: string;
  transport: string;
  vehicleNo: string;
  deliveryDate: string;
};

export const EMPTY_SHIPPING: ShippingForm = {
  shipAddress: "",
  shipPhone: "",
  transport: "",
  vehicleNo: "",
  deliveryDate: "",
};

export type CartLine = {
  productId: string;
  name: string;
  unitId: string;
  unitName: string;
  unitOptions: { unitId: string; name: string; sellPrice: string }[];
  qty: string;
  unitPrice: string;
  extraQty?: string; // ເສັ້ນເສດ (ຫົວໜ່ວຍຖານ) ເມື່ອຂາຍເປັນມັດ — ວ່າງ = ບໍ່ມີ
  weightActual?: string; // ນ້ຳໜັກຊັ່ງຈິງ (ວ່າງ = ຄິດເອງ)
  priceChanged?: boolean; // ເອີ້ນຄືນຈາກບິນທີ່ພັກ ແລະລາຄາປັດຈຸບັນຕ່າງຈາກຕອນພັກ
};

/** ລາຄາ/ຫົວໜ່ວຍຖານ ຂອງລາຍການ (ໃຊ້ຄິດເສັ້ນເສດ) — ຫົວໜ່ວຍທຳອິດຄືຖານ */
export function baseUnitOf(line: CartLine) {
  return line.unitOptions[0];
}

/** ຂາຍເປັນມັດ (ຫົວໜ່ວຍທີ່ເລືອກ ≠ ຖານ) → ເປີດຊ່ອງ "ເສັ້ນເສດ" */
export function isBundleLine(line: CartLine) {
  return !!baseUnitOf(line) && line.unitId !== baseUnitOf(line).unitId;
}

export const WALK_IN = "__walkin__";

/** ຈຳນວນຂອງລາຍການເປັນຫົວໜ່ວຍຖານ (ໄວ້ທຽບກັບສະຕັອກ) — ລວມເສັ້ນເສດ */
export function baseQtyOf(line: CartLine, p: PosProduct): number {
  const extra = Number(line.extraQty || 0); // ເສັ້ນເສດ (ຫົວໜ່ວຍຖານ)
  if (line.unitId === p.baseUnitId) return Number(line.qty || 0) + extra;
  const pu = p.units.find((u) => u.unitId === line.unitId);
  return Number(line.qty || 0) * Number(pu?.factor ?? 1) + extra;
}

/** ຍอดรวมของลาຍการ (มัด + เส้นเศษ) ເປັນ LAK */
export function lineTotal(line: CartLine): number {
  const main = Number(line.qty || 0) * Number(line.unitPrice || 0);
  if (!isBundleLine(line)) return main;
  const extra =
    Number(line.extraQty || 0) * Number(baseUnitOf(line).sellPrice || 0);
  return main + extra;
}

/** ຕົວເລືອກຫົວໜ່ວຍຂອງສິນຄ້າ (ຖານກ່ອນ) ພ້ອມລາຄາຕາມລະດັບລາຄາຂອງລູກຄ້າ */
export function unitOptionsFor(p: PosProduct, tier: Tier): CartLine["unitOptions"] {
  return [
    { unitId: p.baseUnitId, name: p.baseUnit.name, sellPrice: basePriceFor(p, tier) },
    ...p.units.map((u) => ({ unitId: u.unitId, name: u.unit.name, sellPrice: unitPriceFor(p, u.unitId, tier) })),
  ];
}

/** ສະຖານະຂາຍທີ່ຕ້ອງເກັບຕອນພັກບິນ */
export type PosSaleState = {
  cart: CartLine[];
  customerId: string; // WALK_IN = ລູກຄ້າທົ່ວໄປ
  customerName: string;
  discount: string;
  shipping: ShippingForm;
  quoteId: string | undefined;
};

/** ກະຕ່າ → payload ຂອງບິນທີ່ພັກ (ເກັບແຕ່ສິ່ງທີ່ຈຳເປັນ; ຊື່ / ຫົວໜ່ວຍ ສ້າງຄືນຈາກສິນຄ້າປັດຈຸບັນ) */
export function toHeldPayload(s: PosSaleState): HeldPayload {
  return {
    lines: s.cart.map((l) => ({
      productId: l.productId,
      unitId: l.unitId,
      qty: l.qty.trim(),
      unitPrice: l.unitPrice.trim(),
      extraQty: (l.extraQty ?? "").trim(),
      weightActual: (l.weightActual ?? "").trim(),
    })),
    customerId: s.customerId === WALK_IN ? null : s.customerId,
    customerName: s.customerId === WALK_IN ? s.customerName.trim() : "",
    discount: s.discount.trim(),
    ...s.shipping,
    quoteId: s.quoteId ?? null,
  };
}

export type RestoredCart = PosSaleState & {
  /** ລາຍການທີ່ຖືກຕັດ: ສິນຄ້າຖືກປິດ / ລຶບ ຫຼືຫົວໜ່ວຍບໍ່ມີແລ້ວ */
  dropped: number;
  /** ລາຍການທີ່ລາຄາປັດຈຸບັນຕ່າງຈາກຕອນພັກ (ຍັງໃຊ້ລາຄາຕອນພັກ) */
  priceChanged: number;
  /** ລູກຄ້າເດີມບໍ່ມີແລ້ວ → ປ່ຽນເປັນລູກຄ້າທົ່ວໄປ */
  customerMissing: boolean;
};

/**
 * ບິນທີ່ພັກ → ກະຕ່າ ຈາກຂໍ້ມູນສິນຄ້າ / ລູກຄ້າປັດຈຸບັນ.
 * ຄົງລາຄາຕອນພັກໄວ້ (ລາຄາທີ່ບອກລູກຄ້າແລ້ວ) ແຕ່ໝາຍລາຍການທີ່ລາຄາປ່ຽນ ໃຫ້ແຄຊເຊຍກວດ
 */
export function restoreCart(payload: HeldPayload, products: PosProduct[], customers: CustomerOption[]): RestoredCart {
  const customer = payload.customerId ? customers.find((c) => c.id === payload.customerId) : undefined;
  const customerMissing = !!payload.customerId && !customer;
  const tier: Tier = customer?.priceTier ?? "RETAIL";
  let dropped = 0;
  let priceChanged = 0;
  const cart: CartLine[] = [];
  for (const line of payload.lines) {
    const p = products.find((x) => x.id === line.productId);
    const unitOptions = p ? unitOptionsFor(p, tier) : [];
    const unit = unitOptions.find((u) => u.unitId === line.unitId);
    if (!p || !unit) {
      dropped++;
      continue;
    }
    const changed = Number(unit.sellPrice) !== Number(line.unitPrice);
    if (changed) priceChanged++;
    cart.push({
      productId: p.id,
      name: p.name,
      unitId: unit.unitId,
      unitName: unit.name,
      unitOptions,
      qty: line.qty,
      unitPrice: line.unitPrice,
      ...(line.extraQty ? { extraQty: line.extraQty } : {}),
      ...(line.weightActual ? { weightActual: line.weightActual } : {}),
      ...(changed ? { priceChanged: true } : {}),
    });
  }
  return {
    cart,
    customerId: customer ? customer.id : WALK_IN,
    customerName: payload.customerName,
    discount: payload.discount,
    shipping: {
      shipAddress: payload.shipAddress,
      shipPhone: payload.shipPhone,
      transport: payload.transport,
      vehicleNo: payload.vehicleNo,
      deliveryDate: payload.deliveryDate,
    },
    quoteId: payload.quoteId ?? undefined,
    dropped,
    priceChanged,
    customerMissing,
  };
}
