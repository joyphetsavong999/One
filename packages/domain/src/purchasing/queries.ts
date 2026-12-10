import type { Db } from "../db";
import { listActiveProductsWithCost, listActiveProductsWithUnits } from "../master/pickers";
import { reorderSuggestion } from "./po";

// read model ຂອງແອັບຈັດຊື້ — api ເອີ້ນ, web ໃຊ້ type

export function listSuppliers(db: Db) {
  return db.supplier.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
}

export async function getPurchasesPageData(db: Db) {
  const [purchases, suppliers, products] = await Promise.all([
    db.purchase.findMany({
      include: {
        supplier: { select: { name: true } },
        user: { select: { name: true } },
        items: { include: { product: { select: { name: true } } } },
        // ไม่ดึง data (ตัวไฟล์) มาด้วย — โหลดผ่าน /api/attachments/[id] ตอนแสดง
        attachments: {
          select: { id: true, filename: true, mimeType: true, size: true },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    listSuppliers(db),
    listActiveProductsWithCost(db),
  ]);
  return { purchases, suppliers, products };
}

/** PO ທີ່ອະນຸມັດແລ້ວ ລໍຖ້າຮັບເຄື່ອງ (ໜ້າ "ຮັບເຄື່ອງເຂົ້າ" ຂອງແອັບສາງ) */
export function listPurchasesToReceive(db: Db) {
  return db.purchase.findMany({
    where: { status: { in: ["ORDERED", "PARTIAL"] } },
    include: {
      supplier: { select: { name: true } },
      items: { include: { product: { select: { name: true } } } },
    },
    orderBy: [{ expectedAt: "asc" }, { createdAt: "asc" }],
  });
}

export function listPurchaseRequests(db: Db) {
  return db.purchaseRequest.findMany({
    include: {
      requestedBy: { select: { name: true } },
      items: { include: { product: { select: { name: true, baseUnit: { select: { name: true } } } } } },
      purchases: { select: { code: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

/** ຕົ້ນທຶນລ່າສຸດ (ຕໍ່ຫົວໜ່ວຍຖານ) + ຜູ້ສະໜອງລ່າສຸດ ຂອງແຕ່ລະສິນຄ້າ */
export async function lastSupplierPrices(db: Db, productIds?: string[]) {
  const rows = await db.supplierPrice.findMany({
    where: productIds ? { productId: { in: productIds } } : {},
    include: { supplier: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const last = new Map<string, { supplierId: string; supplierName: string; unitCost: number; at: Date }>();
  for (const r of rows) {
    if (!last.has(r.productId)) {
      last.set(r.productId, { supplierId: r.supplier.id, supplierName: r.supplier.name, unitCost: Number(r.unitCost), at: r.createdAt });
    }
  }
  return last;
}

/** ຈຳນວນທີ່ກຳລັງສັ່ງ (ຫົວໜ່ວຍຖານ) = PO ທີ່ຍັງບໍ່ຮັບຄົບ (ລໍຖ້າອະນຸມັດ / ສັ່ງແລ້ວ / ຮັບບາງສ່ວນ) */
export async function onOrderByProduct(db: Db) {
  const items = await db.purchaseItem.findMany({
    where: { purchase: { status: { in: ["DRAFT", "PENDING_APPROVAL", "ORDERED", "PARTIAL"] } } },
    select: { productId: true, qty: true, qtyBase: true, qtyReceived: true },
  });
  const map = new Map<string, number>();
  for (const it of items) {
    const qty = Number(it.qty);
    const left = qty > 0 ? (Number(it.qtyBase) * (qty - Number(it.qtyReceived))) / qty : 0;
    if (left > 1e-9) map.set(it.productId, (map.get(it.productId) ?? 0) + left);
  }
  return map;
}

/** ແນະນຳສັ່ງຊື້: ສິນຄ້າທີ່ ສະຕັອກ + ກຳລັງສັ່ງ < ຈຸດສັ່ງຊື້ */
export async function getReorderSuggestions(db: Db) {
  const [products, onOrder] = await Promise.all([
    db.product.findMany({
      where: { isActive: true, minStock: { gt: 0 } },
      select: { id: true, sku: true, name: true, stockQty: true, minStock: true, baseUnit: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
    onOrderByProduct(db),
  ]);
  const last = await lastSupplierPrices(db, products.map((p) => p.id));
  return products
    .map((p) => {
      const stock = Number(p.stockQty);
      const ordered = onOrder.get(p.id) ?? 0;
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        unit: p.baseUnit.name,
        stock,
        onOrder: ordered,
        minStock: Number(p.minStock),
        suggested: reorderSuggestion(stock, ordered, Number(p.minStock)),
        lastSupplier: last.get(p.id)?.supplierName ?? null,
        lastCost: last.get(p.id)?.unitCost ?? null,
      };
    })
    .filter((r) => r.suggested > 0);
}

/** ປຽບທຽບລາຄາ: ລາຄາລ່າສຸດຂອງແຕ່ລະຜູ້ສະໜອງ ຕໍ່ສິນຄ້າ (ຕໍ່ຫົວໜ່ວຍຖານ) */
export async function getPriceComparison(db: Db) {
  const rows = await db.supplierPrice.findMany({
    include: {
      supplier: { select: { name: true } },
      product: { select: { name: true, baseUnit: { select: { name: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });
  type Entry = { supplier: string; unitCost: number; at: Date; count: number };
  const byProduct = new Map<string, { name: string; unit: string; suppliers: Map<string, Entry> }>();
  for (const r of rows) {
    const p = byProduct.get(r.productId) ?? { name: r.product.name, unit: r.product.baseUnit.name, suppliers: new Map() };
    const e = p.suppliers.get(r.supplierId);
    if (e) e.count += 1;
    else p.suppliers.set(r.supplierId, { supplier: r.supplier.name, unitCost: Number(r.unitCost), at: r.createdAt, count: 1 });
    byProduct.set(r.productId, p);
  }
  return [...byProduct.entries()]
    .map(([productId, p]) => ({
      productId,
      name: p.name,
      unit: p.unit,
      suppliers: [...p.suppliers.values()].sort((a, b) => a.unitCost - b.unitCost),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * ໜ້າໃບຂໍຊື້: ໃບຂໍ + ສິນຄ້າ (ບໍ່ມີຕົ້ນທຶນ) + ຜູ້ສະໜອງ + ລາຄາລ່າສຸດຕໍ່ສິນຄ້າ.
 * lastPrice ເປັນ object (Map ສົ່ງເປັນ JSON ບໍ່ໄດ້)
 */
export async function requestsPage(db: Db) {
  const [requests, products, suppliers, last] = await Promise.all([
    listPurchaseRequests(db),
    listActiveProductsWithUnits(db),
    listSuppliers(db),
    lastSupplierPrices(db),
  ]);
  return {
    requests,
    products,
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.name })),
    lastPrice: Object.fromEntries([...last].map(([pid, v]) => [pid, { supplierId: v.supplierId, unitCost: v.unitCost }])),
  };
}

/** ໜ້າແນະນຳສັ່ງຊື້: ລາຍການແນະນຳ + ສິນຄ້າ (ບໍ່ມີຕົ້ນທຶນ) */
export async function reorderPage(db: Db) {
  const [rows, products] = await Promise.all([getReorderSuggestions(db), listActiveProductsWithUnits(db)]);
  return { rows, products };
}

export type SupplierRows = Awaited<ReturnType<typeof listSuppliers>>;
export type PurchasesPage = Awaited<ReturnType<typeof getPurchasesPageData>>;
export type ToReceiveRows = Awaited<ReturnType<typeof listPurchasesToReceive>>;
export type RequestsPage = Awaited<ReturnType<typeof requestsPage>>;
export type ReorderPage = Awaited<ReturnType<typeof reorderPage>>;
export type PriceRows = Awaited<ReturnType<typeof getPriceComparison>>;
