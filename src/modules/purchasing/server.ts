import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { nextCode } from "@/core/codes";
import { notify } from "@/core/notify";

// Public API ຝັ່ງ server ຂອງ module purchasing

type Tx = Prisma.TransactionClient;

export type PoLineInput = {
  productId: string;
  /** ບໍ່ລະບຸ = ຫົວໜ່ວຍຖານ */
  unitId?: string;
  qty: number;
  unitCost: number; // ຕໍ່ຫົວໜ່ວຍທີ່ເລືອກ (LAK)
};

/** ແປງລາຍການເປັນຫົວໜ່ວຍຖານ + snapshot ຊື່ຫົວໜ່ວຍ */
export async function buildPurchaseRows(items: PoLineInput[]) {
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) } },
    include: { baseUnit: true, units: { include: { unit: true } } },
  });
  const rows: { productId: string; unitName: string; qty: number; qtyBase: number; unitCost: number; totalCost: number }[] = [];
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) return { ok: false as const, error: "ບໍ່ພົບສິນຄ້າ" };
    let factor = 1;
    let unitName = product.baseUnit.name;
    if (item.unitId && item.unitId !== product.baseUnitId) {
      const pu = product.units.find((u) => u.unitId === item.unitId);
      if (!pu) return { ok: false as const, error: "ຫົວໜ່ວຍບໍ່ຖືກຕ້ອງ" };
      factor = Number(pu.factor);
      unitName = pu.unit.name;
    }
    rows.push({
      productId: item.productId,
      unitName,
      qty: item.qty,
      qtyBase: item.qty * factor,
      unitCost: item.unitCost,
      totalCost: item.qty * item.unitCost,
    });
  }
  return { ok: true as const, rows };
}

/**
 * ສ້າງ PO ສະຖານະ "ລໍຖ້າອະນຸມັດ" (ທຸກໃບຕ້ອງອະນຸມັດ) + ແຈ້ງເຕືອນຜູ້ອະນຸມັດ
 */
export async function createPurchaseOrder(
  tx: Tx,
  po: {
    userId: string;
    supplierId: string;
    rows: Awaited<ReturnType<typeof buildPurchaseRows>> extends infer R ? (R extends { rows: infer X } ? X : never) : never;
    supplierInvoiceNo?: string;
    note?: string;
    expectedAt?: Date | null;
    requestId?: string;
  }
) {
  const totalCost = po.rows.reduce((sum, r) => sum + r.totalCost, 0);
  const code = await nextCode(tx, "PO");
  const purchase = await tx.purchase.create({
    data: {
      code,
      supplierId: po.supplierId,
      userId: po.userId,
      status: "PENDING_APPROVAL",
      supplierInvoiceNo: po.supplierInvoiceNo || null,
      note: po.note || null,
      expectedAt: po.expectedAt ?? null,
      requestId: po.requestId ?? null,
      totalCost: new Prisma.Decimal(totalCost.toFixed(2)),
      items: { create: po.rows },
    },
  });
  await notify(tx, {
    app: "purchasing",
    level: "MANAGE",
    type: "po.pending",
    subject: code,
    link: "/purchasing/purchases",
  });
  return purchase;
}
