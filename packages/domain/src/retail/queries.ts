import { Prisma } from "../generated/prisma/client";
import type { Db } from "../db";
import { getExchangeRates, getSettings, posMaxDiscountPct } from "../settings";
import { listActiveProductsWithUnits, listPosCustomerOptions } from "../master/pickers";
import { listCategories } from "../master/queries";
import { reservedByProduct } from "../sales/reserved";
import { computeShiftSummary, getOpenShift } from "./shift";
import { countHeldBills } from "./held";

// read model ຂອງແອັບຂາຍໜ້າຮ້ານ — api ເອີ້ນ, web ໃຊ້ type

export function listSalesHistory(db: Db) {
  return db.sale.findMany({
    include: {
      customer: { select: { name: true } },
      user: { select: { name: true } },
      // ບໍ່ສົ່ງຕົ້ນທຶນ (costBase) ໄປ browser — ໜ້ານີ້ບໍ່ສະແດງ
      items: { omit: { costBase: true }, include: { product: { select: { name: true } } } },
      payments: { orderBy: { paidAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
}

/** ຂໍ້ມູນໜ້າ POS (+ ໂຫຼດໃບສະເໜີລາຄາເຂົ້າກະຕ່າ ຖ້າເປີດຈາກໃບສະເໜີ) */
export async function getPosPageData(db: Db, quoteId: string | undefined) {
  const now = new Date();
  const thirtyDaysAgo = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 30
  );
  const [products, categories, customers, rates, hotItems] = await Promise.all([
    listActiveProductsWithUnits(db),
    listCategories(db),
    listPosCustomerOptions(db),
    getExchangeRates(db),
    // ສິນຄ້າຂາຍດີ 30 ວັນຫຼ້າສຸດ — ສະແດງກ່ອນໃນ POS
    db.saleItem.groupBy({
      by: ["productId"],
      where: {
        sale: { status: "COMPLETED", createdAt: { gte: thirtyDaysAgo } },
      },
      _sum: { qtyBase: true },
      orderBy: { _sum: { qtyBase: "desc" } },
      take: 24,
    }),
  ]);
  const hotIds = hotItems.map((h) => h.productId);

  // ເປີດຈາກໃບສະເໜີລາຄາ → ໂຫຼດລາຍການເຂົ້າກະຕ່າ
  let initialQuote = null;
  // ໃບສະເໜີຂອງລູກຄ້າໂຄງການ: ໜ້າຮ້ານບໍ່ຂາຍລາຄາໂຄງການ → ບໍ່ໂຫຼດເຂົ້າກະຕ່າ (ອອກບິນຜ່ານໃບສັ່ງຂາຍ)
  let quoteBlocked = false;
  if (quoteId) {
    const quote = await db.quotation.findFirst({
      where: { id: quoteId, status: "OPEN" },
      include: {
        customer: { select: { priceTier: true } },
        items: {
          include: {
            product: {
              include: {
                baseUnit: { select: { name: true } },
                units: { include: { unit: { select: { name: true } } } },
              },
            },
          },
        },
      },
    });
    if (quote?.customer?.priceTier === "PROJECT") quoteBlocked = true;
    else if (quote) {
      initialQuote = {
        quoteId: quote.id,
        customerId: quote.customerId,
        customerName: quote.customerName ?? "",
        discount: Number(quote.discount) > 0 ? quote.discount.toString() : "",
        shipAddress: quote.shipAddress ?? "",
        shipPhone: quote.shipPhone ?? "",
        transport: quote.transport ?? "",
        cart: quote.items.map((it) => ({
          productId: it.productId,
          name: it.product.name,
          unitId: it.unitId,
          unitName: it.unitName,
          unitOptions: [
            {
              unitId: it.product.baseUnitId,
              name: it.product.baseUnit.name,
              sellPrice: it.product.sellPrice.toString(),
            },
            ...it.product.units.map((u) => ({
              unitId: u.unitId,
              name: u.unit.name,
              sellPrice: u.sellPrice.toString(),
            })),
          ],
          qty: it.qty.toString(),
          unitPrice: it.unitPrice.toString(),
        })),
      };
    }
  }

  // ສະຕັອກທີ່ສະແດງ/ກວດໃນ POS = ພ້ອມຂາຍ (ຫັກສ່ວນທີ່ໃບສັ່ງຂາຍຈອງໄວ້)
  const [reserved, heldCount] = await Promise.all([reservedByProduct(db), countHeldBills(db)]);
  const sellable = products.map((p) =>
    reserved.has(p.id)
      ? { ...p, stockQty: new Prisma.Decimal((Number(p.stockQty) - reserved.get(p.id)!).toFixed(4)) }
      : p
  );
  // ສ່ວນຫຼຸດສູງສຸດຂອງແຄຊເຊຍ (%) — ໜ້າ POS ສະແດງ / ບລັອກກ່ອນ (server ກວດອີກຄັ້ງ ລວມຕົ້ນທຶນ)
  const maxDiscountPct = posMaxDiscountPct(await getSettings(db));
  return { products: sellable, categories, customers, rates, hotIds, initialQuote, heldCount, maxDiscountPct, quoteBlocked };
}

/** ເອກະສານທີ່ພິມ (ສຳເນົາ) — ກັ່ນຕອງຕາມບິນຂາຍ / ໃບສະເໜີລາຄາ */
export function listPrintedDocs(db: Db, filter: "SALE" | "QUOTE" | null) {
  return db.printedDoc.findMany({
    where:
      filter === "SALE"
        ? { saleId: { not: null } }
        : filter === "QUOTE"
          ? { quoteId: { not: null } }
          : {},
    select: {
      id: true,
      docType: true,
      createdAt: true,
      sale: { select: { code: true } },
      quote: { select: { code: true } },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
}

/** ໜ້າກະເງິນສົດ: ກະທີ່ເປີດຢູ່ຂອງຂ້ອຍ (+ ສະຫຼຸບສົດ) ແລະປະຫວັດກະ (ທຸກຄົນ ຖ້າເປັນຜູ້ຈັດການ) */
export async function getShiftsPageData(db: Db, userId: string, seeAll: boolean) {
  const [open, history, myHeldCount] = await Promise.all([
    getOpenShift(db, userId),
    db.cashShift.findMany({
      where: seeAll ? {} : { userId },
      include: { user: { select: { name: true } } },
      orderBy: { openedAt: "desc" },
      take: 100,
    }),
    // ບິນທີ່ຂ້ອຍພັກໄວ້ — ເຕືອນຕອນປິດກະ (ບໍ່ຫ້າມປິດ)
    countHeldBills(db, userId),
  ]);
  const openSummary = open ? await computeShiftSummary(db, open) : null;
  // ກະເປີດຂອງຄົນອື່ນ (ຜູ້ຈັດການປິດແທນໄດ້): ຄິດຍອດສົດໃຫ້
  const others = await Promise.all(
    history
      .filter((h) => h.status === "OPEN" && h.userId !== userId)
      .map(async (h) => ({ id: h.id, summary: await computeShiftSummary(db, h) }))
  );
  return { open, openSummary, history, othersOpen: Object.fromEntries(others.map((o) => [o.id, o.summary])), myHeldCount };
}

export type SalesHistoryRows = Awaited<ReturnType<typeof listSalesHistory>>;
export type PosPage = Awaited<ReturnType<typeof getPosPageData>>;
export type PrintedDocRows = Awaited<ReturnType<typeof listPrintedDocs>>;
export type ShiftsPage = Awaited<ReturnType<typeof getShiftsPageData>>;
