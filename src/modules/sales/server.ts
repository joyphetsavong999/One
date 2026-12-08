import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { nextCode } from "@/core/codes";
import { getExchangeRates } from "@/core/settings";
import { moveStockMany } from "@/modules/warehouse/server";
import { parseDeliveryDate, type SaleData } from "@/modules/sales/lib/sale-schema";
import { AccountingError, postJournal, saleLines } from "@/modules/accounting/server";

// Public API ຝັ່ງ server ຂອງ domain ການຂາຍ (ໃຊ້ໂດຍ retail ແລະ wholesale)

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

export type SaleResult =
  | { ok: true; code: string; changeLak: number }
  | { ok: false; error: string };

export type RecordSaleOptions = {
  /** ກະເງິນສົດ (ບິນ POS) — null = ບໍ່ຜູກກະ (ເຊັ່ນ ອອກບິນຈາກໃບສັ່ງຂາຍ) */
  shiftId: string | null;
  /** ບໍ່ລະບຸ = ຕາມລະດັບລາຄາຂອງລູກຄ້າ */
  channel?: "RETAIL" | "WHOLESALE";
  salesOrderId?: string;
  /** ຈຳນວນທີ່ຖືກຈອງ (ຫົວໜ່ວຍຖານ) ຕໍ່ສິນຄ້າ — ຫັກອອກຈາກສະຕັອກພ້ອມຂາຍ */
  reserved?: Map<string, number>;
  /** ເອີ້ນໃນ transaction ດຽວກັນ ຫຼັງສ້າງບິນ (ເຊັ່ນ ອັບເດດຈຳນວນທີ່ສົ່ງຂອງໃບສັ່ງຂາຍ) */
  afterCreate?: (tx: Tx, saleId: string) => Promise<void>;
};

/**
 * ຈຳນວນທີ່ໃບສັ່ງຂາຍຈອງໄວ້ (ຫົວໜ່ວຍຖານ) ຕໍ່ສິນຄ້າ = ສ່ວນທີ່ຍັງບໍ່ໄດ້ອອກບິນ ຂອງໃບ OPEN/PARTIAL
 * excludeOrderId: ບໍ່ນັບໃບນີ້ (ຕອນອອກບິນຈາກໃບນັ້ນເອງ)
 */
export async function reservedByProduct(
  db: Db,
  productIds?: string[],
  excludeOrderId?: string
): Promise<Map<string, number>> {
  const items = await db.salesOrderItem.findMany({
    where: {
      ...(productIds ? { productId: { in: productIds } } : {}),
      order: { status: { in: ["OPEN", "PARTIAL"] }, ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}) },
    },
    select: { productId: true, qty: true, qtyBase: true, deliveredQty: true },
  });
  const map = new Map<string, number>();
  for (const it of items) {
    const qty = Number(it.qty);
    const left = qty > 0 ? (Number(it.qtyBase) * (qty - Number(it.deliveredQty))) / qty : 0;
    if (left > 1e-9) map.set(it.productId, (map.get(it.productId) ?? 0) + left);
  }
  return map;
}

/**
 * ບັນທຶກບິນຂາຍ: ແປງຫົວໜ່ວຍ, ກວດສະຕັອກ, ຊຳລະຫຼາຍຊ່ອງທາງ/ສະກຸນ, ວົງເງິນເຄຣດິດ,
 * ສ້າງບິນ + ຕັດສະຕັອກ + ການຊຳລະ ໃນ transaction ດຽວ. ຜູ້ເອີ້ນກວດສິດ ແລະ revalidate ເອງ.
 */
export async function recordSale(
  userId: string,
  data: SaleData,
  opts: RecordSaleOptions
): Promise<SaleResult> {
  const {
    customerId,
    customerName,
    quoteId,
    discount,
    note,
    items,
    payments,
    shipAddress,
    shipPhone,
    transport,
    vehicleNo,
    deliveryDate,
  } = data;

  // ມີຂໍ້ມູນຈັດສົ່ງ/ວັນນັດ = ບິນນີ້ຕ້ອງຈັດສົ່ງ → ເຂົ້າຄິວລໍຖ້າສົ່ງ
  const deliveryDateAt = parseDeliveryDate(deliveryDate);
  const needsDelivery = Boolean(
    deliveryDateAt || shipAddress || transport || vehicleNo
  );

  // ແປງລາຍການເປັນຫົວໜ່ວຍຖານ + snapshot ຊື່ຫົວໜ່ວຍ/ຕົ້ນທຶນ
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) } },
    include: { baseUnit: true, units: { include: { unit: true } } },
  });
  const rows: {
    productId: string;
    unitName: string;
    qty: number;
    qtyBase: number;
    unitPrice: number;
    costBase: number;
    total: number;
    weightActual: number | null;
  }[] = [];
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) return { ok: false, error: "ບໍ່ພົບສິນຄ້າ" };
    // ຂອງໝົດ → ຂາຍບໍ່ໄດ້. ຂາຍໜ້າຮ້ານ: ສະຕັອກພ້ອມຂາຍ = ສະຕັອກ − ທີ່ໃບສັ່ງຂາຍຈອງໄວ້
    const available = Number(product.stockQty) - (opts.reserved?.get(product.id) ?? 0);
    if (Number(product.stockQty) <= 0 || available <= 0) {
      return { ok: false, error: `ສິນຄ້າໝົດ ຂາຍບໍ່ໄດ້: ${product.name}` };
    }
    let factor = 1;
    let unitName = product.baseUnit.name;
    if (item.unitId !== product.baseUnitId) {
      const pu = product.units.find((u) => u.unitId === item.unitId);
      if (!pu) return { ok: false, error: "ຫົວໜ່ວຍບໍ່ຖືກຕ້ອງ" };
      factor = Number(pu.factor);
      unitName = pu.unit.name;
    }
    rows.push({
      productId: item.productId,
      unitName,
      qty: item.qty,
      qtyBase: item.qty * factor,
      unitPrice: item.unitPrice,
      costBase: Number(product.costPrice),
      total: item.qty * item.unitPrice,
      weightActual: item.weightActual ? item.weightActual : null,
    });
  }

  const subtotal = rows.reduce((sum, r) => sum + r.total, 0);
  const total = subtotal - discount;
  if (total < 0) return { ok: false, error: "ສ່ວນຫຼຸດເກີນຍອດບິນ" };

  // ແປງທຸກຊ່ອງທາງຊຳລະເປັນ LAK
  type PayLine = {
    method: "CASH" | "TRANSFER";
    currency: "LAK" | "THB" | "USD";
    amountForeign: number | null;
    exchangeRate: number | null;
    lak: number;
  };
  let rates: { THB: number; USD: number } | null = null;
  const payLines: PayLine[] = [];
  for (const pl of payments) {
    if (pl.amountReceived <= 0) continue;
    let lak = pl.amountReceived;
    let exchangeRate: number | null = null;
    let amountForeign: number | null = null;
    if (pl.currency !== "LAK") {
      rates ??= await getExchangeRates();
      exchangeRate = rates[pl.currency];
      if (!exchangeRate) return { ok: false, error: "ຍັງບໍ່ຕັ້ງເຣດແລກປ່ຽນ" };
      amountForeign = pl.amountReceived;
      lak = pl.amountReceived * exchangeRate;
    }
    payLines.push({
      method: pl.method,
      currency: pl.currency,
      amountForeign,
      exchangeRate,
      lak,
    });
  }

  // ຮັບເກີນຍອດ = ເງິນທອນ / ຮັບບໍ່ຄົບ = ຕິດໜີ້ (ຕ້ອງມີລູກຄ້າ + ຢູ່ໃນວົງເງິນ)
  const receivedLak = payLines.reduce((sum, l) => sum + l.lak, 0);
  const paidLak = Math.min(receivedLak, total);
  const changeLak = Math.max(receivedLak - total, 0);

  if (paidLak < total) {
    if (!customerId) return { ok: false, error: "ຂາຍຕິດໜີ້ຕ້ອງເລືອກລູກຄ້າ" };
    // ກວດວົງເງິນເຄຣດິດ: ໜີ້ຄ້າງ + ໜີ້ໃໝ່ ຕ້ອງບໍ່ເກີນ creditLimit
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { creditLimit: true },
    });
    if (!customer) return { ok: false, error: "ບໍ່ພົບລູກຄ້າ" };
    const agg = await prisma.sale.aggregate({
      where: {
        customerId,
        status: "COMPLETED",
        paymentStatus: { in: ["UNPAID", "PARTIAL"] },
      },
      _sum: { total: true, paidAmount: true },
    });
    const outstanding =
      Number(agg._sum.total ?? 0) - Number(agg._sum.paidAmount ?? 0);
    if (outstanding + (total - paidLak) > Number(customer.creditLimit)) {
      return { ok: false, error: "ເກີນວົງເງິນເຄຣດິດຂອງລູກຄ້າ" };
    }
  }

  const paymentStatus =
    paidLak >= total ? "PAID" : paidLak > 0 ? "PARTIAL" : "UNPAID";

  // ຊ່ອງທາງ: ລູກຄ້າທີ່ໃຊ້ລາຄາສົ່ງ/ໂຄງການ = ຂາຍສົ່ງ, ນອກນັ້ນ = ຂາຍໜ້າຮ້ານ
  const tier = customerId
    ? (await prisma.customer.findUnique({ where: { id: customerId }, select: { priceTier: true } }))?.priceTier
    : null;
  const channel = opts.channel ?? (tier && tier !== "RETAIL" ? "WHOLESALE" : "RETAIL");

  let code = "";
  try {
    await prisma.$transaction(async (tx) => {
      code = await nextCode(tx, "INV");
      const sale = await tx.sale.create({
        data: {
          code,
          customerId: customerId || null,
          userId: userId,
          channel,
          shiftId: opts.shiftId,
          salesOrderId: opts.salesOrderId ?? null,
          paymentStatus,
          subtotal: new Prisma.Decimal(subtotal.toFixed(2)),
          discount: new Prisma.Decimal(discount.toFixed(2)),
          total: new Prisma.Decimal(total.toFixed(2)),
          paidAmount: new Prisma.Decimal(paidLak.toFixed(2)),
          customerName: customerId ? null : customerName || null,
          shipAddress: shipAddress || null,
          shipPhone: shipPhone || null,
          transport: transport || null,
          vehicleNo: vehicleNo || null,
          deliveryStatus: needsDelivery ? "PENDING" : "NONE",
          deliveryDate: deliveryDateAt,
          note: note || null,
          items: {
            create: rows.map((r) => ({
              productId: r.productId,
              unitName: r.unitName,
              qty: r.qty,
              qtyBase: r.qtyBase,
              unitPrice: new Prisma.Decimal(r.unitPrice.toFixed(2)),
              costBase: new Prisma.Decimal(r.costBase.toFixed(2)),
              total: new Prisma.Decimal(r.total.toFixed(2)),
              weightActual:
                r.weightActual != null
                  ? new Prisma.Decimal(r.weightActual.toFixed(4))
                  : null,
            })),
          },
        },
      });

      // ຕັດສະຕັອກ + ledger (ຜ່ານ module warehouse)
      await moveStockMany(
        tx,
        rows.map((r) => ({
          productId: r.productId,
          userId: userId,
          type: "SALE" as const,
          qtyBase: -r.qtyBase,
          refType: "sale" as const,
          refId: sale.id,
        }))
      );

      // ຂາຍຈາກໃບສະເໜີ → mark ເປັນ ACCEPTED
      if (quoteId) {
        await tx.quotation.updateMany({
          where: { id: quoteId, status: "OPEN" },
          data: { status: "ACCEPTED", saleId: sale.id },
        });
      }

      if (opts.afterCreate) await opts.afterCreate(tx, sale.id);

      // ບັນທຶກແຕ່ລະຊ່ອງທາງ — ຕັດສ່ວນເກີນ (ເງິນທອນ) ອອກຈາກຊ່ອງທາງທ້າຍ
      let remaining = total;
      const booked: { method: "CASH" | "TRANSFER"; amount: number }[] = [];
      for (const line of payLines) {
        const rec = Math.min(line.lak, remaining);
        remaining -= rec;
        if (rec <= 0.005) continue;
        booked.push({ method: line.method, amount: Number(rec.toFixed(2)) });
        // ຖືກຕັດບາງສ່ວນ → ຫຼຸດຍອດສະກຸນຕ່າງປະເທດຕາມສັດສ່ວນ
        const foreign =
          line.amountForeign !== null
            ? line.amountForeign * (rec / line.lak)
            : null;
        await tx.payment.create({
          data: {
            saleId: sale.id,
            userId: userId,
            method: line.method,
            currency: line.currency,
            amount: new Prisma.Decimal(rec.toFixed(2)),
            amountForeign:
              foreign !== null ? new Prisma.Decimal(foreign.toFixed(2)) : null,
            exchangeRate:
              line.exchangeRate !== null
                ? new Prisma.Decimal(line.exchangeRate.toFixed(4))
                : null,
          },
        });
      }

      // ລົງບັນຊີອັດຕະໂນມັດ: ລາຍຮັບ / ເງິນ / ລູກໜີ້ + ຕົ້ນທຶນຂາຍ
      await postJournal(tx, {
        refType: "sale",
        refId: sale.id,
        memo: `ຂາຍ ${code}`,
        userId,
        lines: saleLines({
          total: Number(total.toFixed(2)),
          payments: booked,
          cogs: rows.reduce((sum, r) => sum + Number((r.costBase * r.qtyBase).toFixed(2)), 0),
        }),
      });
      // DB ຢູ່ຄລາວ + ບິນລາຍການຫຼາຍ → ຕ້ອງໃຫ້ເວລາຫຼາຍກວ່າ default 5 ວິນາທີ
    }, { timeout: 60_000, maxWait: 10_000 });
  } catch (e) {
    if (e instanceof AccountingError) return { ok: false, error: e.message };
    console.error("createSale failed:", e);
    return { ok: false, error: "ບັນທຶກການຂາຍບໍ່ສຳເລັດ" };
  }

  return { ok: true, code, changeLak };
}
