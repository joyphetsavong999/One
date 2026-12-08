import "server-only";
import { Prisma } from "@/generated/prisma/client";

// Public API ຝັ່ງ server ຂອງ module warehouse — module ອື່ນ (sales, purchasing) ປ່ຽນສະຕັອກຜ່ານບ່ອນນີ້ເທົ່ານັ້ນ

type Tx = Prisma.TransactionClient;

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

/**
 * ປ່ຽນສະຕັອກ 1 ລາຍການ: ອັບເດດ Product.stockQty (cache) + ບັນທຶກ StockMovement (ledger, append-only)
 * ໃນ transaction ດຽວກັນ. ຄືນຍອດຄົງເຫຼືອໃໝ່.
 */
export async function moveStock(tx: Tx, m: StockMove): Promise<Prisma.Decimal> {
  const qtyBase = dec4(m.qtyBase);
  const product = await tx.product.update({
    where: { id: m.productId },
    data: { ...m.productData, stockQty: { increment: qtyBase } },
    select: { stockQty: true },
  });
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
      select: { stockQty: true },
    });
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
    select: { stockQty: true },
  });
  const diff = m.actualQty - Number(product.stockQty);
  if (Math.abs(diff) < 1e-9) return 0;
  await moveStock(tx, { productId: m.productId, userId: m.userId, type: "ADJUST", qtyBase: diff, note: m.note });
  return diff;
}
