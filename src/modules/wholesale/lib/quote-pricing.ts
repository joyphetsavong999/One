import { unitPriceFor, type Tier } from "@one/domain/sales/pricing";

// ລາຄາໃນຟອມໃບສະເໜີລາຄາຕາມລະດັບລູກຄ້າ (pure — ທົດສອບໄດ້). ຂາຍສົ່ງໃຊ້ລາຄາໂຄງການໄດ້ (ຕ່າງຈາກໜ້າຮ້ານ)

export type QuoteProduct = {
  id: string;
  baseUnitId: string;
  baseUnit: { name: string };
  sellPrice: string;
  priceWsCash?: string | null;
  priceWsCredit?: string | null;
  priceProject?: string | null;
  units: { unitId: string; factor: string; sellPrice: string; unit: { name: string } }[];
};

export type ItemForm = {
  productId: string;
  unitId: string;
  unitOptions: { unitId: string; name: string; sellPrice: string }[];
  qty: string;
  unitPrice: string;
};

const src = (p: QuoteProduct) => ({
  baseUnitId: p.baseUnitId,
  sellPrice: p.sellPrice,
  priceWsCash: p.priceWsCash ?? null,
  priceWsCredit: p.priceWsCredit ?? null,
  priceProject: p.priceProject ?? null,
  units: p.units,
});

/** ຫົວໜ່ວຍ + ລາຄາຕາມລະດັບ */
export function unitOptionsFor(p: QuoteProduct, tier: Tier): ItemForm["unitOptions"] {
  return [
    { unitId: p.baseUnitId, name: p.baseUnit.name, sellPrice: unitPriceFor(src(p), p.baseUnitId, tier) },
    ...p.units.map((u) => ({ unitId: u.unitId, name: u.unit.name, sellPrice: unitPriceFor(src(p), u.unitId, tier) })),
  ];
}

/** ລາຄາລະດັບຂອງແຖວ (null = ຍັງບໍ່ເລືອກສິນຄ້າ) */
export function tierPriceOf(item: ItemForm, products: QuoteProduct[], tier: Tier): number | null {
  const p = products.find((x) => x.id === item.productId);
  return p ? Number(unitPriceFor(src(p), item.unitId, tier)) : null;
}

/** ແຖວໃໝ່ຫຼັງເລືອກສິນຄ້າ: ຫົວໜ່ວຍຖານ + ລາຄາລະດັບ */
export function itemForProduct(p: QuoteProduct, tier: Tier, qty = ""): ItemForm {
  const unitOptions = unitOptionsFor(p, tier);
  return { productId: p.id, unitId: p.baseUnitId, unitOptions, qty, unitPrice: unitOptions[0].sellPrice };
}

/**
 * ປ່ຽນລູກຄ້າ (ລະດັບ) → ທຸກແຖວໃຊ້ລາຄາຂອງລະດັບໃໝ່. changed = ຈຳນວນແຖວທີ່ລາຄາປ່ຽນ
 * (ລວມແຖວທີ່ເຄີຍແກ້ລາຄາເອງ — ຜູ້ໃຊ້ໄດ້ຮັບແຈ້ງ)
 */
export function repriceItems(items: ItemForm[], products: QuoteProduct[], tier: Tier): { items: ItemForm[]; changed: number } {
  let changed = 0;
  const next = items.map((it) => {
    const p = products.find((x) => x.id === it.productId);
    if (!p) return it;
    const unitOptions = unitOptionsFor(p, tier);
    const price = unitOptions.find((u) => u.unitId === it.unitId)?.sellPrice ?? it.unitPrice;
    if (Number(price) !== Number(it.unitPrice)) changed++;
    return { ...it, unitOptions, unitPrice: price };
  });
  return { items: next, changed };
}
