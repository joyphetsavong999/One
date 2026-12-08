"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { moveStock, moveStockMany } from "@/modules/warehouse/server";
import { audit } from "@/core/audit";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { nextCode } from "@/core/codes";
import { getExchangeRates } from "@/core/settings";
import { getOpenShift } from "@/modules/retail/server";

const itemSchema = z.object({
  productId: z.string().min(1),
  unitId: z.string().min(1),
  qty: z.coerce.number().positive(),
  unitPrice: z.coerce.number().min(0),
  weightActual: z.coerce.number().min(0).optional(), // ນ້ຳໜັກຊັ່ງຈິງ (ບໍ່ໃສ່ = ຄິດເອງ)
});

const shippingSchema = z.object({
  customerName: z.string().trim().optional(), // ຊື່ລູກຄ້າພິມເອງ (ບໍ່ຢູ່ໃນລະບົບ)
  shipAddress: z.string().trim().optional(),
  shipPhone: z.string().trim().optional(),
  transport: z.string().trim().optional(),
  vehicleNo: z.string().trim().optional(),
  deliveryDate: z.string().trim().optional(), // ວັນນັດສົ່ງ (YYYY-MM-DD ຈາກ input date)
});

// ວັນນັດສົ່ງ: string ຫວ່າງ/ຜິດຮູບແບບ = ບໍ່ນັດ
function parseDeliveryDate(value?: string): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const paymentLineSchema = z.object({
  method: z.enum(["CASH", "TRANSFER"]),
  currency: z.enum(["LAK", "THB", "USD"]).default("LAK"),
  amountReceived: z.coerce.number().min(0).default(0), // ຕາມສະກຸນທີ່ຮັບ
});

const saleSchema = shippingSchema.extend({
  customerId: z.string().nullable().optional(),
  quoteId: z.string().optional(), // ຂາຍຈາກໃບສະເໜີລາຄາ
  discount: z.coerce.number().min(0).default(0),
  note: z.string().trim().optional(),
  items: z.array(itemSchema).min(1),
  // ຊຳລະໄດ້ຫຼາຍຊ່ອງທາງໃນບິນດຽວ (ສົດ+ໂອນ) — ຮັບບໍ່ຄົບຍອດ = ຕິດໜີ້
  payments: z.array(paymentLineSchema).max(4).default([]),
});

export type SaleShippingInput = {
  customerName?: string;
  shipAddress?: string;
  shipPhone?: string;
  transport?: string;
  vehicleNo?: string;
  deliveryDate?: string;
};

export type SalePaymentLine = {
  method: "CASH" | "TRANSFER";
  currency?: "LAK" | "THB" | "USD";
  amountReceived?: number | string;
};

export type SaleInput = SaleShippingInput & {
  customerId?: string | null;
  quoteId?: string;
  discount?: number | string;
  note?: string;
  items: {
    productId: string;
    unitId: string;
    qty: number | string;
    unitPrice: number | string; // ລາຄາ/ຫົວໜ່ວຍທີ່ເລືອກ (LAK)
    weightActual?: number | string;
  }[];
  payments: SalePaymentLine[];
};

export type SaleResult =
  | { ok: true; code: string; changeLak: number }
  | { ok: false; error: string };

export async function createSale(input: SaleInput): Promise<SaleResult> {
  const session = await requireApp("retail", "EDIT");
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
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
  } = parsed.data;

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
    // ຂອງໝົດ (ສະຕັອກ ≤ 0) → ຂາຍບໍ່ໄດ້
    if (Number(product.stockQty) <= 0) {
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

  // ຂາຍໃນ POS ຕ້ອງມີກະເງິນສົດທີ່ເປີດຢູ່ (ເງິນສົດທີ່ຮັບຈະນັບເຂົ້າກະນີ້)
  const shift = await getOpenShift(prisma, session.user.id);
  if (!shift) return { ok: false, error: "ກະລຸນາເປີດກະກ່ອນຂາຍ" };

  // ຊ່ອງທາງ: ລູກຄ້າທີ່ໃຊ້ລາຄາສົ່ງ/ໂຄງການ = ຂາຍສົ່ງ, ນອກນັ້ນ = ຂາຍໜ້າຮ້ານ
  const tier = customerId
    ? (await prisma.customer.findUnique({ where: { id: customerId }, select: { priceTier: true } }))?.priceTier
    : null;
  const channel = tier && tier !== "RETAIL" ? "WHOLESALE" : "RETAIL";

  let code = "";
  try {
    await prisma.$transaction(async (tx) => {
      code = await nextCode(tx, "INV");
      const sale = await tx.sale.create({
        data: {
          code,
          customerId: customerId || null,
          userId: session.user.id,
          channel,
          shiftId: shift.id,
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
          userId: session.user.id,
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

      // ບັນທຶກແຕ່ລະຊ່ອງທາງ — ຕັດສ່ວນເກີນ (ເງິນທອນ) ອອກຈາກຊ່ອງທາງທ້າຍ
      let remaining = total;
      for (const line of payLines) {
        const rec = Math.min(line.lak, remaining);
        remaining -= rec;
        if (rec <= 0.005) continue;
        // ຖືກຕັດບາງສ່ວນ → ຫຼຸດຍອດສະກຸນຕ່າງປະເທດຕາມສັດສ່ວນ
        const foreign =
          line.amountForeign !== null
            ? line.amountForeign * (rec / line.lak)
            : null;
        await tx.payment.create({
          data: {
            saleId: sale.id,
            userId: session.user.id,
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
      // DB ຢູ່ຄລາວ + ບິນລາຍການຫຼາຍ → ຕ້ອງໃຫ້ເວລາຫຼາຍກວ່າ default 5 ວິນາທີ
    }, { timeout: 60_000, maxWait: 10_000 });
  } catch (e) {
    console.error("createSale failed:", e);
    return { ok: false, error: "ບັນທຶກການຂາຍບໍ່ສຳເລັດ" };
  }

  revalidatePath("/retail/pos");
  revalidatePath("/retail/sales");
  revalidatePath("/wholesale/quotes");
  revalidatePath("/master/products");
  revalidatePath("/warehouse/stock");
  revalidatePath("/wholesale/debtors");
  revalidatePath("/exec");
  return { ok: true, code, changeLak };
}

/** ແກ້ໄຂຂໍ້ມູນຈັດສົ່ງຍ້ອນຫຼັງ — ກໍລະນີລືມປ້ອນຕອນຂາຍ ບໍ່ຕ້ອງຍົກເລີກບິນ */
export async function updateSaleShipping(
  id: string,
  input: SaleShippingInput
): Promise<ActionResult> {
  await requireApp("retail", "EDIT");
  const parsed = shippingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  const { customerName, shipAddress, shipPhone, transport, vehicleNo, deliveryDate } =
    parsed.data;
  const deliveryDateAt = parseDeliveryDate(deliveryDate);
  const needsDelivery = Boolean(
    deliveryDateAt || shipAddress || transport || vehicleNo
  );
  try {
    const sale = await prisma.sale.findUniqueOrThrow({
      where: { id },
      select: { deliveryStatus: true },
    });
    await prisma.sale.update({
      where: { id },
      data: {
        customerName: customerName || null,
        shipAddress: shipAddress || null,
        shipPhone: shipPhone || null,
        transport: transport || null,
        vehicleNo: vehicleNo || null,
        deliveryDate: deliveryDateAt,
        // ສົ່ງແລ້ວ = ຄົງສະຖານະໄວ້ / ນອກນັ້ນຄິດໃໝ່ຕາມຂໍ້ມູນຈັດສົ່ງ
        ...(sale.deliveryStatus !== "DELIVERED" && {
          deliveryStatus: needsDelivery ? "PENDING" : "NONE",
        }),
      },
    });
  } catch {
    return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidatePath("/retail/sales");
  return { ok: true };
}

/** ຢືນຢັນວ່າສົ່ງເຄື່ອງແລ້ວ — ພະນັກງານຈັດສົ່ງກົດຫຼັງສົ່ງສຳເລັດ */
export async function markSaleDelivered(id: string): Promise<ActionResult> {
  await requireApp("retail", "EDIT");
  try {
    const sale = await prisma.sale.findUniqueOrThrow({
      where: { id },
      select: { status: true, deliveryStatus: true },
    });
    if (sale.status !== "COMPLETED")
      return { ok: false, error: "ບິນນີ້ຖືກຍົກເລີກແລ້ວ" };
    if (sale.deliveryStatus === "DELIVERED")
      return { ok: false, error: "ບິນນີ້ສົ່ງແລ້ວ" };
    await prisma.sale.update({
      where: { id },
      data: { deliveryStatus: "DELIVERED", deliveredAt: new Date() },
    });
  } catch {
    return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidatePath("/retail/sales");
  revalidatePath("/exec");
  return { ok: true };
}

const returnSchema = z.object({
  saleId: z.string().min(1),
  items: z
    .array(
      z.object({
        saleItemId: z.string().min(1),
        qty: z.coerce.number().positive(),
      })
    )
    .min(1),
});

export type ReturnInput = {
  saleId: string;
  items: { saleItemId: string; qty: number | string }[];
};

export type ReturnResult =
  | { ok: true; refundLak: number }
  | { ok: false; error: string };

/** ຮັບຄືນສິນຄ້າບາງລາຍການ — ຄືນສະຕັອກ + ຫຼຸດຍອດບິນ + ຄິດເງິນຄືນ */
export async function returnSaleItems(input: ReturnInput): Promise<ReturnResult> {
  const session = await requireApp("retail", "MANAGE");
  const parsed = returnSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { saleId, items } = parsed.data;

  let refundLak = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUniqueOrThrow({
        where: { id: saleId },
        include: { items: true },
      });
      if (sale.status !== "COMPLETED") throw new Error("CANCELLED");

      let returnAmount = 0;
      for (const ret of items) {
        const si = sale.items.find((x) => x.id === ret.saleItemId);
        if (!si) throw new Error("NOT_FOUND");
        const remaining = Number(si.qty) - Number(si.returnedQty);
        if (ret.qty > remaining + 1e-9) throw new Error("OVER");

        // ຄືນສະຕັອກຕາມສັດສ່ວນຫົວໜ່ວຍຖານ
        const qtyBaseReturn = (Number(si.qtyBase) / Number(si.qty)) * ret.qty;
        returnAmount += Number(si.unitPrice) * ret.qty;

        await tx.saleItem.update({
          where: { id: si.id },
          data: { returnedQty: { increment: ret.qty } },
        });
        await moveStock(tx, {
          productId: si.productId,
          userId: session.user.id,
          type: "RETURN",
          qtyBase: qtyBaseReturn,
          refType: "sale",
          refId: sale.id,
          note: `ຮັບຄືນ ${sale.code}`,
        });
      }

      // ຍອດບິນໃໝ່ + ເງິນຄືນ (ຖ້າຈ່າຍໄວ້ຫຼາຍກວ່າຍອດໃໝ່)
      const newSubtotal = Number(sale.subtotal) - returnAmount;
      const newTotal = Math.max(newSubtotal - Number(sale.discount), 0);
      refundLak = Math.max(Number(sale.paidAmount) - newTotal, 0);
      const newPaid = Number(sale.paidAmount) - refundLak;

      if (refundLak > 0) {
        await tx.payment.create({
          data: {
            saleId: sale.id,
            userId: session.user.id,
            method: "CASH",
            currency: "LAK",
            amount: new Prisma.Decimal((-refundLak).toFixed(2)),
            note: `ຄືນເງິນ (ຮັບຄືນສິນຄ້າ)`,
          },
        });
      }
      await tx.sale.update({
        where: { id: sale.id },
        data: {
          subtotal: new Prisma.Decimal(newSubtotal.toFixed(2)),
          total: new Prisma.Decimal(newTotal.toFixed(2)),
          paidAmount: new Prisma.Decimal(newPaid.toFixed(2)),
          paymentStatus:
            newPaid >= newTotal ? "PAID" : newPaid > 0 ? "PARTIAL" : "UNPAID",
        },
      });
      await audit(tx, {
        userId: session.user.id,
        action: "sale.return",
        refType: "sale",
        refId: sale.id,
        detail: { code: sale.code, items, returnAmount, refundLak },
      });
    }, { timeout: 60_000, maxWait: 10_000 });
  } catch (e) {
    const msg =
      e instanceof Error && e.message === "OVER"
        ? "ຈຳນວນຄືນຫຼາຍກວ່າທີ່ຂາຍ"
        : e instanceof Error && e.message === "CANCELLED"
          ? "ບິນນີ້ຖືກຍົກເລີກແລ້ວ"
          : "ບັນທຶກບໍ່ສຳເລັດ";
    return { ok: false, error: msg };
  }

  revalidatePath("/retail/sales");
  revalidatePath("/warehouse/stock");
  revalidatePath("/master/products");
  revalidatePath("/retail/pos");
  revalidatePath("/wholesale/debtors");
  revalidatePath("/exec");
  return { ok: true, refundLak };
}

export async function cancelSale(id: string): Promise<ActionResult> {
  const session = await requireApp("retail", "MANAGE");
  try {
    await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUniqueOrThrow({
        where: { id },
        include: { items: true },
      });
      if (sale.status !== "COMPLETED") throw new Error("ALREADY_CANCELLED");

      // ຄືນສະຕັອກທຸກລາຍການ
      // ຄືນສະຕັອກສະເພາະສ່ວນທີ່ຍັງບໍ່ໄດ້ຮັບຄືນ (ສ່ວນທີ່ຮັບຄືນແລ້ວ ຄືນສະຕັອກໄປຕອນຮັບຄືນ)
      await moveStockMany(
        tx,
        sale.items
          .map((item) => {
            const qty = Number(item.qty);
            const notReturned = qty > 0 ? (qty - Number(item.returnedQty)) / qty : 0;
            return {
              productId: item.productId,
              userId: session.user.id,
              type: "RETURN" as const,
              qtyBase: Number(item.qtyBase) * notReturned,
              refType: "sale" as const,
              refId: sale.id,
              note: `ຍົກເລີກບິນ ${sale.code}`,
            };
          })
          .filter((m) => m.qtyBase > 1e-9)
      );
      await tx.sale.update({
        where: { id },
        data: { status: "CANCELLED" },
      });
      await audit(tx, {
        userId: session.user.id,
        action: "sale.cancel",
        refType: "sale",
        refId: sale.id,
        detail: { code: sale.code, total: Number(sale.total) },
      });
    }, { timeout: 60_000, maxWait: 10_000 });
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error && e.message === "ALREADY_CANCELLED"
          ? "ບິນນີ້ຖືກຍົກເລີກແລ້ວ"
          : "ຍົກເລີກບິນບໍ່ສຳເລັດ",
    };
  }
  revalidatePath("/retail/sales");
  revalidatePath("/master/products");
  revalidatePath("/warehouse/stock");
  revalidatePath("/wholesale/debtors");
  revalidatePath("/exec");
  return { ok: true };
}
