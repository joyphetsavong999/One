import { Prisma } from "../generated/prisma/client";
import type { Tx } from "../db";
import { notify } from "../notify";
import { postJournal } from "../accounting/posting";
import { stockAdjustLines } from "../accounting/journal";
import { weightedAverageCost } from "./costing";

// ປ່ຽນສະຕັອກ (ledger append-only) — ໃຊ້ຮ່ວມ web + api. module ອື່ນ (sales, purchasing) — module ອື່ນ (sales, purchasing) ປ່ຽນສະຕັອກຜ່ານບ່ອນນີ້ເທົ່ານັ້ນ

export type StockMove = {
  productId: string;
  userId: string;
  type: "PURCHASE" | "SALE" | "RETURN" | "ADJUST";
  /** + ເຂົ້າ / − ອອກ (ຫົວໜ່ວຍຖານ) */
  qtyBase: number | Prisma.Decimal;
  refType?: "sale" | "purchase";
  refId?: string;
  note?: string;
  /** ອັບເດດຊ່ອງອື່ນຂອງສິນຄ້າພ້ອມກັນ (ເຊັ່ນ ຕົ້ນທຶນສະເລ່ຍຕອນຮັບເຂົ້າ) */
  productData?: Omit<Prisma.ProductUpdateInput, "stockQty">;
};

const dec4 = (n: number | Prisma.Decimal) =>
  n instanceof Prisma.Decimal ? n : new Prisma.Decimal(n.toFixed(4));

const PRODUCT_AFTER = { stockQty: true, minStock: true, name: true } as const;

/**
 * ສະຕັອກຫຼຸດລົງຕ່ຳກວ່າຈຸດສັ່ງຊື້ (ຈາກ >= minStock ມາ < minStock) → ແຈ້ງເຕືອນຄົນທີ່ມີສິດໃນແອັບສາງ.
 * ເງື່ອນໄຂດຽວກັບ "ສິນຄ້າໃກ້ໝົດ" ໃນພາບລວມ (stockQty < minStock)
 */
async function notifyIfLow(
  tx: Tx,
  qtyBase: Prisma.Decimal,
  p: { stockQty: Prisma.Decimal; minStock: Prisma.Decimal; name: string }
) {
  const min = Number(p.minStock);
  const after = Number(p.stockQty);
  const before = after - Number(qtyBase);
  if (min > 0 && Number(qtyBase) < 0 && after < min && before >= min) {
    await notify(tx, { app: "warehouse", type: "stock.low", subject: p.name, link: "/warehouse/stock" });
  }
}

/**
 * ປ່ຽນສະຕັອກ 1 ລາຍການ: ອັບເດດ Product.stockQty (cache) + ບັນທຶກ StockMovement (ledger, append-only)
 * ໃນ transaction ດຽວກັນ. ຄືນຍອດຄົງເຫຼືອໃໝ່.
 */
export async function moveStock(tx: Tx, m: StockMove): Promise<Prisma.Decimal> {
  const qtyBase = dec4(m.qtyBase);
  const product = await tx.product.update({
    where: { id: m.productId },
    data: { ...m.productData, stockQty: { increment: qtyBase } },
    select: PRODUCT_AFTER,
  });
  await notifyIfLow(tx, qtyBase, product);
  await tx.stockMovement.create({
    data: {
      productId: m.productId,
      userId: m.userId,
      type: m.type,
      qtyBase,
      balance: product.stockQty,
      refType: m.refType ?? null,
      refId: m.refId ?? null,
      note: m.note ?? null,
    },
  });
  return product.stockQty;
}

/**
 * ປ່ຽນສະຕັອກຫຼາຍລາຍການ (ບິນລາຍການຫຼາຍ): ອັບເດດສິນຄ້າເທື່ອລະລາຍການ ແຕ່ບັນທຶກ ledger ເປັນ createMany ດຽວ
 * — ຫຼຸດ round-trip ເມື່ອ DB ຢູ່ cloud
 */
export async function moveStockMany(tx: Tx, moves: StockMove[]): Promise<void> {
  const rows: Prisma.StockMovementCreateManyInput[] = [];
  for (const m of moves) {
    const qtyBase = dec4(m.qtyBase);
    const product = await tx.product.update({
      where: { id: m.productId },
      data: { ...m.productData, stockQty: { increment: qtyBase } },
      select: PRODUCT_AFTER,
    });
    await notifyIfLow(tx, qtyBase, product);
    rows.push({
      productId: m.productId,
      userId: m.userId,
      type: m.type,
      qtyBase,
      balance: product.stockQty,
      refType: m.refType ?? null,
      refId: m.refId ?? null,
      note: m.note ?? null,
    });
  }
  if (rows.length > 0) await tx.stockMovement.createMany({ data: rows });
}

/** ຕັ້ງສະຕັອກໃຫ້ເທົ່າກັບຈຳນວນນັບຈິງ (ADJUST). ບໍ່ມີຜົນຕ່າງ → ບໍ່ບັນທຶກ. ຄືນຜົນຕ່າງ */
export async function setStockCount(
  tx: Tx,
  m: { productId: string; userId: string; actualQty: number; note?: string }
): Promise<number> {
  const product = await tx.product.findUniqueOrThrow({
    where: { id: m.productId },
    select: { stockQty: true, costPrice: true, name: true },
  });
  const diff = m.actualQty - Number(product.stockQty);
  if (Math.abs(diff) < 1e-9) return 0;
  await moveStock(tx, { productId: m.productId, userId: m.userId, type: "ADJUST", qtyBase: diff, note: m.note });
  // ລົງບັນຊີ: ມູນຄ່າຜົນຕ່າງ = ຜົນຕ່າງ × ຕົ້ນທຶນສະເລ່ຍ
  await postJournal(tx, {
    refType: "stock",
    refId: m.productId,
    memo: `ປັບສະຕັອກ ${product.name}${m.note ? ` (${m.note})` : ""}`,
    userId: m.userId,
    lines: stockAdjustLines(Number((diff * Number(product.costPrice)).toFixed(2))),
  });
  return diff;
}

/**
 * ຮັບສິນຄ້າເຂົ້າສະຕັອກ (ຈາກໃບຮັບເຄື່ອງ / PO): ບວກສະຕັອກ + ຄິດຕົ້ນທຶນສະເລ່ຍໃໝ່ + ບັນທຶກ ledger
 */
export async function receiveStock(
  tx: Tx,
  r: { productId: string; userId: string; qtyBase: Prisma.Decimal; totalCost: Prisma.Decimal; purchaseId: string }
): Promise<void> {
  const product = await tx.product.findUniqueOrThrow({
    where: { id: r.productId },
    select: { stockQty: true, costPrice: true },
  });
  const newCost = weightedAverageCost(
    Number(product.stockQty),
    Number(product.costPrice),
    Number(r.qtyBase),
    Number(r.totalCost)
  );
  await moveStock(tx, {
    productId: r.productId,
    userId: r.userId,
    type: "PURCHASE",
    qtyBase: r.qtyBase,
    refType: "purchase",
    refId: r.purchaseId,
    productData: { costPrice: new Prisma.Decimal(newCost.toFixed(2)) },
  });
}
