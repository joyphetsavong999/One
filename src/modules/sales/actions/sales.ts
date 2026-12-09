"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { moveStock, moveStockMany } from "@/modules/warehouse/server";
import { audit } from "@/core/audit";
import { cancelLines, postJournal, returnLines } from "@/modules/accounting/server";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { getOpenShift } from "@/modules/retail/server";
import { recordSale, reservedByProduct, type SaleResult } from "@/modules/sales/server";
import {
  parseDeliveryDate,
  saleSchema,
  shippingSchema,
  type SaleInput,
  type SaleShippingInput,
} from "@/modules/sales/lib/sale-schema";

export type { SaleInput, SalePaymentLine, SaleShippingInput } from "@/modules/sales/lib/sale-schema";
export type { SaleResult } from "@/modules/sales/server";

/** ຂາຍໃນ POS: ຕ້ອງມີກະເປີດ · ສະຕັອກທີ່ໃບສັ່ງຂາຍຈອງໄວ້ ຂາຍໜ້າຮ້ານບໍ່ໄດ້ */
export async function createSale(input: SaleInput): Promise<SaleResult> {
  const session = await requireApp("retail", "EDIT");
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };

  // ເງິນສົດທີ່ຮັບຈະນັບເຂົ້າກະນີ້
  const shift = await getOpenShift(prisma, session.user.id);
  if (!shift) return { ok: false, error: "ກະລຸນາເປີດກະກ່ອນຂາຍ" };

  const reserved = await reservedByProduct(
    prisma,
    parsed.data.items.map((i) => i.productId)
  );
  const res = await recordSale(session.user.id, parsed.data, { shiftId: shift.id, reserved });
  if (!res.ok) return res;

  revalidatePath("/retail/pos");
  revalidatePath("/retail/sales");
  revalidatePath("/wholesale/quotes");
  revalidatePath("/master/products");
  revalidatePath("/warehouse/stock");
  revalidatePath("/wholesale/debtors");
  revalidatePath("/exec");
  return res;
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
      let costReturned = 0;
      for (const ret of items) {
        const si = sale.items.find((x) => x.id === ret.saleItemId);
        if (!si) throw new Error("NOT_FOUND");
        const remaining = Number(si.qty) - Number(si.returnedQty);
        if (ret.qty > remaining + 1e-9) throw new Error("OVER");

        // ຄືນສະຕັອກຕາມສັດສ່ວນຫົວໜ່ວຍຖານ
        const qtyBaseReturn = (Number(si.qtyBase) / Number(si.qty)) * ret.qty;
        returnAmount += Number(si.unitPrice) * ret.qty;
        costReturned += Number((Number(si.costBase) * qtyBaseReturn).toFixed(2));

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
      // ລົງບັນຊີ: ລາຍຮັບຫຼຸດ / ຄືນເງິນ + ໜີ້ຫຼຸດ · ສິນຄ້າກັບເຂົ້າ / ຕົ້ນທຶນຂາຍຫຼຸດ
      await postJournal(tx, {
        refType: "sale",
        refId: sale.id,
        memo: `ຮັບຄືນສິນຄ້າ ${sale.code}`,
        userId: session.user.id,
        lines: returnLines({
          oldTotal: Number(sale.total),
          oldPaid: Number(sale.paidAmount),
          newTotal: Number(newTotal.toFixed(2)),
          newPaid: Number(newPaid.toFixed(2)),
          refund: Number(refundLak.toFixed(2)),
          costReturned,
        }),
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
      // ລົງບັນຊີ: ກັບລາຍຮັບທີ່ເຫຼືອເຂົ້າລູກໜີ້ (ເງິນທີ່ຮັບແລ້ວ = ເຄຣດິດລູກຄ້າ) + ຕົ້ນທຶນສ່ວນທີ່ຍັງບໍ່ຄືນ ກັບເຂົ້າສະຕັອກ
      await postJournal(tx, {
        refType: "sale",
        refId: sale.id,
        memo: `ຍົກເລີກບິນ ${sale.code}`,
        userId: session.user.id,
        lines: cancelLines({
          total: Number(sale.total),
          costUnreturned: sale.items.reduce((sum, item) => {
            const qty = Number(item.qty);
            const notReturned = qty > 0 ? (qty - Number(item.returnedQty)) / qty : 0;
            return sum + Number((Number(item.costBase) * Number(item.qtyBase) * notReturned).toFixed(2));
          }, 0),
        }),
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
