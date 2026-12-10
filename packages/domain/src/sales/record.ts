import { Prisma, type PrismaClient } from "../generated/prisma/client";
import type { Tx } from "../db";
import { nextCode } from "../codes";
import { getExchangeRates } from "../settings";
import { moveStockMany } from "../warehouse/stock";
import { AccountingError, postJournal } from "../accounting/posting";
import { saleLines } from "../accounting/journal";
import { parseDeliveryDate, type SaleData } from "./schema";
import { reservedByProduct } from "./reserved";
import { findShortages, needByProduct, shortageMessage, type Shortage } from "./stock-check";
import { audit } from "../audit";
import { notify } from "../notify";
import { retailTierOf, unitPriceFor } from "./pricing";
import { needsApproval, priceIssueMessage, reviewPrices, type PriceReview } from "./price-review";

// ບັນທຶກບິນຂາຍ — ໃຊ້ຮ່ວມ web (POS) + api (ອອກບິນຈາກໃບສັ່ງຂາຍ)

export type SaleResult =
  | { ok: true; id: string; code: string; changeLak: number }
  | {
      ok: false;
      error: string;
      shortages?: Shortage[];
      /** ລາຄາ / ສ່ວນຫຼຸດເກີນທີ່ແຄຊເຊຍໃຫ້ໄດ້ (ບໍ່ມີຕົວເລກຕົ້ນທຶນ) */
      priceIssue?: { discountPct: number; maxPct: number; overLimit: boolean; belowCost: boolean };
    };

class StockShortError extends Error {
  constructor(readonly shortages: Shortage[]) {
    super("STOCK_SHORT");
  }
}

export type RecordSaleOptions = {
  /** ກະເງິນສົດ (ບິນ POS) — null = ບໍ່ຜູກກະ (ເຊັ່ນ ອອກບິນຈາກໃບສັ່ງຂາຍ) */
  shiftId: string | null;
  /** ບໍ່ລະບຸ = ຕາມລະດັບລາຄາຂອງລູກຄ້າ */
  channel?: "RETAIL" | "WHOLESALE";
  salesOrderId?: string;
  /**
   * ກວດສະຕັອກພ້ອມຂາຍ (ສະຕັອກ − ທີ່ໃບສັ່ງຂາຍຈອງ) ໃນ transaction ຫຼັງລັອກສິນຄ້າ.
   * excludeOrderId: ບໍ່ນັບການຈອງຂອງໃບນີ້ (ອອກບິນຈາກໃບນັ້ນເອງ).
   * allowOversell: ຂາຍເກີນໄດ້ — ຜູ້ເອີ້ນຕ້ອງກວດວ່າຜູ້ໃຊ້ມີສິດ MANAGE ກ່ອນ
   */
  stockCheck: { excludeOrderId?: string; allowOversell: boolean };
  /**
   * POS: ກວດລາຄາ / ສ່ວນຫຼຸດທຽບລາຄາຕາມລະດັບລູກຄ້າ (ຫຼືລາຄາໃນໃບສະເໜີ) ແລະຕົ້ນທຶນ.
   * ບໍ່ລະບຸ = ບໍ່ກວດ (ອອກບິນຈາກໃບສັ່ງຂາຍ ໃຊ້ລາຄາທີ່ຕົກລົງແລ້ວ). allowOverride: ຜູ້ເອີ້ນກວດສິດ MANAGE ແລ້ວ
   */
  priceCheck?: { maxPct: number; allowOverride: boolean };
  /** ເອີ້ນໃນ transaction ດຽວກັນ ຫຼັງສ້າງບິນ (ເຊັ່ນ ອັບເດດຈຳນວນທີ່ສົ່ງຂອງໃບສັ່ງຂາຍ) */
  afterCreate?: (tx: Tx, saleId: string) => Promise<void>;
};

/**
 * ບັນທຶກບິນຂາຍ: ແປງຫົວໜ່ວຍ, ກວດສະຕັອກ, ຊຳລະຫຼາຍຊ່ອງທາງ/ສະກຸນ, ວົງເງິນເຄຣດິດ,
 * ສ້າງບິນ + ຕັດສະຕັອກ + ການຊຳລະ ໃນ transaction ດຽວ. ຜູ້ເອີ້ນກວດສິດ ແລະ revalidate ເອງ.
 */
export async function recordSale(
  prisma: PrismaClient,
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
  // ລາຄາປົກກະຕິ: ຂາຍຈາກໃບສະເໜີ = ລາຄາໃນໃບສະເໜີ, ນອກນັ້ນ = ລາຄາຕາມລະດັບລູກຄ້າ (ໂຄງການ = ຍ່ອຍ)
  const customerTier = customerId
    ? (await prisma.customer.findUnique({ where: { id: customerId }, select: { priceTier: true } }))?.priceTier ?? null
    : null;
  const quotePrice = new Map<string, number>();
  if (opts.priceCheck && quoteId) {
    const qItems = await prisma.quotationItem.findMany({ where: { quotationId: quoteId }, select: { productId: true, unitId: true, unitPrice: true } });
    for (const q of qItems) quotePrice.set(`${q.productId}|${q.unitId}`, Number(q.unitPrice));
  }
  const reviewLines: { name: string; qty: number; unitPrice: number; listPrice: number; unitCost: number }[] = [];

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
    let factor = 1;
    let unitName = product.baseUnit.name;
    if (item.unitId !== product.baseUnitId) {
      const pu = product.units.find((u) => u.unitId === item.unitId);
      if (!pu) return { ok: false, error: "ຫົວໜ່ວຍບໍ່ຖືກຕ້ອງ" };
      factor = Number(pu.factor);
      unitName = pu.unit.name;
    }
    reviewLines.push({
      name: product.name,
      qty: item.qty,
      unitPrice: item.unitPrice,
      listPrice: quotePrice.get(`${item.productId}|${item.unitId}`) ?? Number(
          unitPriceFor(
            {
              baseUnitId: product.baseUnitId,
              sellPrice: Number(product.sellPrice),
              priceWsCash: product.priceWsCash == null ? null : Number(product.priceWsCash),
              priceWsCredit: product.priceWsCredit == null ? null : Number(product.priceWsCredit),
              priceProject: product.priceProject == null ? null : Number(product.priceProject),
              units: product.units.map((u) => ({ unitId: u.unitId, factor: Number(u.factor), sellPrice: Number(u.sellPrice) })),
            },
            item.unitId,
            retailTierOf(customerTier)
          )
        ),
      unitCost: Number(product.costPrice) * factor,
    });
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

  // POS: ສ່ວນຫຼຸດລວມເກີນ % ທີ່ຕັ້ງໄວ້ ຫຼືຕ່ຳກວ່າຕົ້ນທຶນ → ຕ້ອງໃຫ້ຜູ້ຈັດການອະນຸຍາດ
  let priceOverride: PriceReview | null = null;
  if (opts.priceCheck) {
    const review = reviewPrices(reviewLines, discount, opts.priceCheck.maxPct);
    if (needsApproval(review)) {
      if (!opts.priceCheck.allowOverride) {
        return {
          ok: false,
          error: priceIssueMessage(review, opts.priceCheck.maxPct),
          priceIssue: {
            discountPct: review.discountPct,
            maxPct: opts.priceCheck.maxPct,
            overLimit: review.overLimit,
            belowCost: review.belowCost.length > 0 || review.billBelowCost,
          },
        };
      }
      priceOverride = review;
    }
  }

  // ແປງທຸກຊ່ອງທາງຊຳລະເປັນ LAK
  type PayLine = {
    method: "CASH" | "TRANSFER";
    currency: "LAK" | "THB" | "USD";
    amountForeign: number | null;
    exchangeRate: number | null;
    lak: number;
    /** ຍອດທີ່ຮັບແທ້ ໃນສະກຸນທີ່ຮັບ (ກ່ອນຫັກເງິນທອນ) — ພິມໃບບິນ */
    tendered: number;
  };
  let rates: { THB: number; USD: number } | null = null;
  const payLines: PayLine[] = [];
  for (const pl of payments) {
    if (pl.amountReceived <= 0) continue;
    let lak = pl.amountReceived;
    let exchangeRate: number | null = null;
    let amountForeign: number | null = null;
    if (pl.currency !== "LAK") {
      rates ??= await getExchangeRates(prisma);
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
      tendered: pl.amountReceived,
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
  const tier = customerTier;
  const channel = opts.channel ?? (tier && tier !== "RETAIL" ? "WHOLESALE" : "RETAIL");

  // ສະຕັອກພ້ອມຂາຍ: ລວມທຸກແຖວຂອງສິນຄ້າດຽວກັນ
  const need = needByProduct(rows);
  const productIds = [...need.keys()].sort();

  let code = "";
  let saleId = "";
  try {
    await prisma.$transaction(async (tx) => {
      // ລັອກສິນຄ້າ (ຮຽງ id ກັນ deadlock) ແລ້ວອ່ານສະຕັອກ + ການຈອງໃໝ່ — 2 ຄົນຂາຍຊິ້ນສຸດທ້າຍພ້ອມກັນ ຜ່ານຄົນດຽວ
      await tx.$queryRaw`SELECT id FROM products WHERE id = ANY(${productIds}) ORDER BY id FOR UPDATE`;
      const fresh = await tx.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, name: true, stockQty: true, baseUnit: { select: { name: true } } },
      });
      const reserved = await reservedByProduct(tx, productIds, opts.stockCheck.excludeOrderId);
      const shortages = findShortages(
        need,
        fresh.map((p) => ({ id: p.id, name: p.name, stockQty: Number(p.stockQty), unitName: p.baseUnit.name })),
        reserved
      );
      if (shortages.length > 0 && !opts.stockCheck.allowOversell) throw new StockShortError(shortages);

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
          changeLak: new Prisma.Decimal(changeLak.toFixed(2)),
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

      saleId = sale.id;
      // ຜູ້ຈັດການອະນຸຍາດລາຄາ / ສ່ວນຫຼຸດ → ບັນທຶກ
      if (priceOverride && opts.priceCheck) {
        await audit(tx, {
          userId,
          action: "sale.priceOverride",
          refType: "sale",
          refId: sale.id,
          detail: {
            code,
            listTotal: priceOverride.listTotal,
            total: priceOverride.total,
            discountPct: priceOverride.discountPct,
            maxPct: opts.priceCheck.maxPct,
            belowCost: priceOverride.belowCost,
            billBelowCost: priceOverride.billBelowCost,
          },
        });
      }
      // ຂາຍເກີນສະຕັອກ (ຜູ້ຈັດການອະນຸຍາດ) → ບັນທຶກ + ແຈ້ງຜູ້ຈັດການ ແລະສາງ
      if (shortages.length > 0) {
        await audit(tx, {
          userId,
          action: "sale.oversell",
          refType: "sale",
          refId: sale.id,
          detail: { code, items: shortages.map((x) => ({ productId: x.productId, name: x.name, sellable: x.sellable, sold: x.need })) },
        });
        const link = `/sales/${sale.id}/print`;
        await notify(tx, { app: channel === "WHOLESALE" ? "wholesale" : "retail", level: "MANAGE", type: "stock.oversell", subject: code, link });
        await notify(tx, { app: "warehouse", type: "stock.oversell", subject: code, link });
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
            tendered: new Prisma.Decimal(line.tendered.toFixed(2)),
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
    if (e instanceof StockShortError) return { ok: false, error: shortageMessage(e.shortages), shortages: e.shortages };
    if (e instanceof AccountingError) return { ok: false, error: e.message };
    console.error("createSale failed:", e);
    return { ok: false, error: "ບັນທຶກການຂາຍບໍ່ສຳເລັດ" };
  }

  return { ok: true, id: saleId, code, changeLak };
}
