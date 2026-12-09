import type { Db } from "../db";
import { reservedByProduct } from "../sales/reserved";
import { priceTable, type PriceRow } from "../sales/pricing";

// ກວດລາຄາ / ຄົ້ນສິນຄ້າ (ອ່ານຢ່າງດຽວ). ບໍ່ສົ່ງຕົ້ນທຶນອອກໄປເລີຍ: select ສະເພາະ field ທີ່ຕ້ອງໃຊ້

export const PRICE_CHECK_LIMIT = 20;
export const PRICE_CHECK_CATEGORY_LIMIT = 50;
export const PRICE_CHECK_MAX_Q = 100;

export type StockInfo = {
  onHand: number;
  reserved: number;
  sellable: number;
  minStock: number;
  low: boolean; // ໃກ້ໝົດ (ຍັງມີ ແຕ່ ≤ ຈຸດສັ່ງຊື້)
  out: boolean; // ພ້ອມຂາຍ ≤ 0
  /** ພ້ອມຂາຍ ແປງເປັນຫົວໜ່ວຍໃຫຍ່ສຸດ: whole ຫົວໜ່ວຍໃຫຍ່ + rest ຫົວໜ່ວຍຖານ */
  big: { unitName: string; factor: number; whole: number; rest: number } | null;
};

const round4 = (n: number) => Math.round(n * 10000) / 10000;

/** ສະຕັອກ: ມີຢູ່ − ຈອງ = ພ້ອມຂາຍ, ແລະແປງເປັນຫົວໜ່ວຍໃຫຍ່ສຸດ (pure) */
export function stockBreakdown(
  onHand: number,
  reserved: number,
  minStock: number,
  units: { name: string; factor: number }[]
): StockInfo {
  const sellable = round4(onHand - reserved);
  const largest = units.filter((u) => u.factor > 1).sort((a, b) => b.factor - a.factor)[0];
  let big: StockInfo["big"] = null;
  if (largest && sellable >= largest.factor) {
    const whole = Math.floor(round4(sellable / largest.factor));
    big = { unitName: largest.name, factor: largest.factor, whole, rest: round4(sellable - whole * largest.factor) };
  }
  return {
    onHand: round4(onHand),
    reserved: round4(reserved),
    sellable,
    minStock: round4(minStock),
    out: sellable <= 0,
    low: sellable > 0 && minStock > 0 && sellable <= minStock,
    big,
  };
}

/** ແຍກຄຳຄົ້ນ: ຕັດຍະຫວ່າງ, ບໍ່ຊ້ຳ, ສູງສຸດ 5 ຄຳ */
export function splitTerms(q: string): string[] {
  return [...new Set(q.trim().split(/\s+/).filter(Boolean))].slice(0, 5);
}

export type PriceCheckItem = {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  size: string | null;
  description: string | null;
  image: string | null;
  category: { id: string; name: string };
  baseUnit: { id: string; name: string };
  /** ຕາຕະລາງລາຄາ 3 ລະດັບ (ບໍ່ມີລາຄາໂຄງການ) + ຊື່ຫົວໜ່ວຍ + barcode ຂອງຫົວໜ່ວຍ */
  prices: (PriceRow & { unitName: string; barcode: string | null })[];
  stock: StockInfo;
  /** ສະແກນ barcode ຂອງຫົວໜ່ວຍໃດ (ໄຮໄລທ໌ແຖວນັ້ນ) */
  matchedUnitId: string | null;
};

export type PriceCheckMatch = "BARCODE" | "SKU" | "SEARCH" | "CATEGORY" | "NONE";
export type PriceCheckResult = { match: PriceCheckMatch; items: PriceCheckItem[]; truncated: boolean };
export type PriceCheckCategory = { id: string; name: string; count: number };

const productSelect = {
  id: true,
  sku: true,
  barcode: true,
  name: true,
  size: true,
  description: true,
  image: true,
  baseUnitId: true,
  sellPrice: true,
  priceWsCash: true,
  priceWsCredit: true,
  priceProject: true,
  stockQty: true,
  minStock: true,
  category: { select: { id: true, name: true } },
  baseUnit: { select: { id: true, name: true } },
  units: { select: { unitId: true, factor: true, sellPrice: true, barcode: true, unit: { select: { name: true } } } },
} as const;

type Row = Awaited<ReturnType<typeof findRows>>[number];

function findRows(db: Db, where: object, take: number) {
  return db.product.findMany({ where: { isActive: true, ...where }, select: productSelect, orderBy: { name: "asc" }, take });
}

async function toItems(db: Db, rows: Row[], matchedUnit?: (r: Row) => string | null): Promise<PriceCheckItem[]> {
  if (rows.length === 0) return [];
  const reserved = await reservedByProduct(db, rows.map((r) => r.id));
  return rows.map((r) => {
    const unitInfo = new Map(r.units.map((u) => [u.unitId, { name: u.unit.name, barcode: u.barcode }]));
    const table = priceTable({
      baseUnitId: r.baseUnitId,
      sellPrice: Number(r.sellPrice),
      priceWsCash: r.priceWsCash == null ? null : Number(r.priceWsCash),
      priceWsCredit: r.priceWsCredit == null ? null : Number(r.priceWsCredit),
      priceProject: r.priceProject == null ? null : Number(r.priceProject),
      units: r.units.map((u) => ({ unitId: u.unitId, factor: Number(u.factor), sellPrice: Number(u.sellPrice) })),
    });
    return {
      id: r.id,
      sku: r.sku,
      barcode: r.barcode,
      name: r.name,
      size: r.size,
      description: r.description,
      image: r.image,
      category: r.category,
      baseUnit: r.baseUnit,
      prices: table.map((row) =>
        row.unitId === r.baseUnitId
          ? { ...row, unitName: r.baseUnit.name, barcode: r.barcode }
          : { ...row, unitName: unitInfo.get(row.unitId)?.name ?? "", barcode: unitInfo.get(row.unitId)?.barcode ?? null }
      ),
      stock: stockBreakdown(
        Number(r.stockQty),
        reserved.get(r.id) ?? 0,
        Number(r.minStock),
        r.units.map((u) => ({ name: u.unit.name, factor: Number(u.factor) }))
      ),
      matchedUnitId: matchedUnit ? matchedUnit(r) : null,
    };
  });
}

/**
 * ຄົ້ນຕາມລຳດັບ ແລະຢຸດເມື່ອພົບ:
 * 1. barcode ຂອງສິນຄ້າ / ຫົວໜ່ວຍ ກົງທັງໝົດ (ບໍ່ສົນໂຕພິມໃຫຍ່-ນ້ອຍ)
 * 2. SKU ກົງທັງໝົດ
 * 3. ທຸກຄຳຕ້ອງພົບໃນ ຊື່ / SKU / ຂະໜາດ (ຢ່າງໜ້ອຍ 2 ໂຕອັກສອນ) ສູງສຸດ 20
 * ສະເພາະສິນຄ້າທີ່ເປີດໃຊ້
 */
export async function searchPriceCheck(db: Db, rawQ: string): Promise<PriceCheckResult> {
  const q = rawQ.trim();
  const none: PriceCheckResult = { match: "NONE", items: [], truncated: false };
  if (!q) return none;
  const eq = { equals: q, mode: "insensitive" as const };

  const byBarcode = await findRows(db, { OR: [{ barcode: eq }, { units: { some: { barcode: eq } } }] }, PRICE_CHECK_LIMIT);
  if (byBarcode.length) {
    const lower = q.toLowerCase();
    const items = await toItems(db, byBarcode, (r) =>
      r.barcode?.toLowerCase() === lower ? r.baseUnitId : (r.units.find((u) => u.barcode?.toLowerCase() === lower)?.unitId ?? null)
    );
    return { match: "BARCODE", items, truncated: false };
  }

  const bySku = await findRows(db, { sku: eq }, PRICE_CHECK_LIMIT);
  if (bySku.length) return { match: "SKU", items: await toItems(db, bySku), truncated: false };

  if (q.length < 2) return none;
  const terms = splitTerms(q);
  const rows = await findRows(
    db,
    {
      AND: terms.map((term) => {
        const c = { contains: term, mode: "insensitive" as const };
        return { OR: [{ name: c }, { sku: c }, { size: c }] };
      }),
    },
    PRICE_CHECK_LIMIT + 1
  );
  if (!rows.length) return none;
  return {
    match: "SEARCH",
    items: await toItems(db, rows.slice(0, PRICE_CHECK_LIMIT)),
    truncated: rows.length > PRICE_CHECK_LIMIT,
  };
}

/** ສິນຄ້າໃນໝວດ (ສູງສຸດ 50) */
export async function priceCheckByCategory(db: Db, categoryId: string): Promise<PriceCheckResult> {
  const rows = await findRows(db, { categoryId }, PRICE_CHECK_CATEGORY_LIMIT + 1);
  return {
    match: rows.length ? "CATEGORY" : "NONE",
    items: await toItems(db, rows.slice(0, PRICE_CHECK_CATEGORY_LIMIT)),
    truncated: rows.length > PRICE_CHECK_CATEGORY_LIMIT,
  };
}

/** ໝວດທີ່ມີສິນຄ້າເປີດໃຊ້ (ສຳລັບປຸ່ມໝວດ ຕອນຊ່ອງຄົ້ນຫາວ່າງ) */
export async function priceCheckCategories(db: Db): Promise<PriceCheckCategory[]> {
  const cats = await db.category.findMany({
    select: { id: true, name: true, _count: { select: { products: { where: { isActive: true } } } } },
    orderBy: { name: "asc" },
  });
  return cats.filter((c) => c._count.products > 0).map((c) => ({ id: c.id, name: c.name, count: c._count.products }));
}
