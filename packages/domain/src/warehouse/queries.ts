import type { Db } from "../db";
import type { PrismaClient } from "../generated/prisma/client";
import { reservedByProduct } from "../sales/reserved";

// read model ຂອງແອັບສາງ — api ເອີ້ນ, web ໃຊ້ type

export async function getStockPageData(db: Db) {
  const [products, movements] = await Promise.all([
    db.product.findMany({
      where: { isActive: true },
      omit: { costPrice: true }, // ໜ້າສະຕັອກບໍ່ສະແດງຕົ້ນທຶນ — ບໍ່ສົ່ງໄປ browser
      include: {
        category: { select: { name: true } },
        baseUnit: { select: { name: true } },
        units: { include: { unit: { select: { name: true } } } },
      },
      orderBy: { name: "asc" },
    }),
    db.stockMovement.findMany({
      include: {
        product: { select: { name: true, baseUnit: { select: { name: true } } } },
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
  ]);
  const reserved = await reservedByProduct(db);
  return { products: products.map((p) => ({ ...p, reserved: reserved.get(p.id) ?? 0 })), movements };
}

export function listStockCounts(db: Db) {
  return db.stockCount.findMany({
    include: { user: { select: { name: true } }, _count: { select: { items: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

/** ໃບນັບສະຕັອກ + ສະຕັອກປັດຈຸບັນ (ເພື່ອເຫັນການເຄື່ອນໄຫວລະຫວ່າງນັບ) */
export function getStockCount(db: Db, id: string) {
  return db.stockCount.findUnique({
    where: { id },
    include: {
      user: { select: { name: true } },
      items: {
        include: {
          product: { select: { name: true, sku: true, stockQty: true, baseUnit: { select: { name: true } }, category: { select: { name: true } } } },
        },
        orderBy: { product: { name: "asc" } },
      },
    },
  });
}

/** ໃບຈັດເຄື່ອງ: ລາຍການຂອງໃບສັ່ງຂາຍທີ່ຍັງບໍ່ສົ່ງ + ບິນທີ່ລໍຖ້າຈັດສົ່ງ */
export async function getPickingData(db: Db) {
  const [orders, pendingSales] = await Promise.all([
    db.salesOrder.findMany({
      where: { status: { in: ["OPEN", "PARTIAL"] } },
      include: {
        customer: { select: { name: true } },
        items: { include: { product: { select: { name: true, stockQty: true } } } },
      },
      orderBy: [{ deliveryDate: "asc" }, { createdAt: "asc" }],
    }),
    db.sale.findMany({
      where: { status: "COMPLETED", deliveryStatus: "PENDING" },
      include: {
        customer: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
      },
      orderBy: [{ deliveryDate: "asc" }, { createdAt: "asc" }],
    }),
  ]);
  return { orders, pendingSales };
}

/** ສິນຄ້າໃກ້ໝົດ (ສະຕັອກ < ຈຸດສັ່ງຊື້) ພ້ອມຈຳນວນທີ່ຖືກຈອງ */
export async function getLowStock(db: PrismaClient) {
  const products = await db.product.findMany({
    where: { isActive: true, minStock: { gt: 0 }, stockQty: { lt: db.product.fields.minStock } },
    select: { id: true, sku: true, name: true, stockQty: true, minStock: true, baseUnit: { select: { name: true } } },
    orderBy: { stockQty: "asc" },
  });
  const reserved = await reservedByProduct(db, products.map((p) => p.id));
  return products.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    unit: p.baseUnit.name,
    stock: Number(p.stockQty),
    minStock: Number(p.minStock),
    reserved: reserved.get(p.id) ?? 0,
  }));
}

export type StockPage = Awaited<ReturnType<typeof getStockPageData>>;
export type StockCountRows = Awaited<ReturnType<typeof listStockCounts>>;
export type StockCountDetail = NonNullable<Awaited<ReturnType<typeof getStockCount>>>;
export type PickingData = Awaited<ReturnType<typeof getPickingData>>;
export type LowStockRows = Awaited<ReturnType<typeof getLowStock>>;
