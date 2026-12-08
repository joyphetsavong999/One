"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { AccountingError, paymentLines, postJournal } from "@/modules/accounting/server";
import { requireAnyApp } from "@/core/access/guard";
import { getExchangeRates } from "@/core/settings";

const paymentSchema = z.object({
  saleId: z.string().min(1),
  method: z.enum(["CASH", "TRANSFER", "OTHER"]),
  currency: z.enum(["LAK", "THB", "USD"]).default("LAK"),
  amountReceived: z.coerce.number().positive(), // ຕາມສະກຸນທີ່ຮັບ
  note: z.string().trim().optional(),
});

export type PaymentInput = {
  saleId: string;
  method: "CASH" | "TRANSFER" | "OTHER";
  currency?: "LAK" | "THB" | "USD";
  amountReceived: number | string;
  note?: string;
};

export type PaymentResult =
  | { ok: true; changeLak: number }
  | { ok: false; error: string };

/** ຮັບຊຳລະໜີ້ຈາກລູກໜີ້ — ຈ່າຍບາງສ່ວນ/ຫຼາຍງວດໄດ້ */
export async function receivePayment(input: PaymentInput): Promise<PaymentResult> {
  const session = await requireAnyApp(["retail", "EDIT"], ["wholesale", "EDIT"]);
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { saleId, method, currency, amountReceived, note } = parsed.data;

  let exchangeRate: number | null = null;
  let amountLak = amountReceived;
  if (currency !== "LAK") {
    const rates = await getExchangeRates();
    exchangeRate = rates[currency];
    if (!exchangeRate) return { ok: false, error: "ຍັງບໍ່ຕັ້ງເຣດແລກປ່ຽນ" };
    amountLak = amountReceived * exchangeRate;
  }

  let changeLak = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findUniqueOrThrow({
        where: { id: saleId },
        select: { status: true, total: true, paidAmount: true, code: true },
      });
      if (sale.status !== "COMPLETED") throw new Error("CANCELLED");
      const outstanding = Number(sale.total) - Number(sale.paidAmount);
      if (outstanding <= 0) throw new Error("ALREADY_PAID");

      // ຈ່າຍເກີນໜີ້ = ທອນຄືນ ບັນທຶກເທົ່າຍອດຄ້າງ
      const paidLak = Math.min(amountLak, outstanding);
      changeLak = Math.max(amountLak - outstanding, 0);
      const newPaid = Number(sale.paidAmount) + paidLak;

      await tx.payment.create({
        data: {
          saleId,
          userId: session.user.id,
          method,
          currency,
          amount: new Prisma.Decimal(paidLak.toFixed(2)),
          amountForeign:
            currency !== "LAK"
              ? new Prisma.Decimal(amountReceived.toFixed(2))
              : null,
          exchangeRate:
            exchangeRate !== null
              ? new Prisma.Decimal(exchangeRate.toFixed(4))
              : null,
          note: note || null,
        },
      });
      await tx.sale.update({
        where: { id: saleId },
        data: {
          paidAmount: new Prisma.Decimal(newPaid.toFixed(2)),
          paymentStatus: newPaid >= Number(sale.total) ? "PAID" : "PARTIAL",
        },
      });
      // ລົງບັນຊີ: Dr ເງິນສົດ/ທະນາຄານ / Cr ລູກໜີ້
      await postJournal(tx, {
        refType: "sale",
        refId: saleId,
        memo: `ຮັບຊຳລະໜີ້ ${sale.code}`,
        userId: session.user.id,
        lines: paymentLines(method, Number(paidLak.toFixed(2))),
      });
    });
  } catch (e) {
    const msg =
      e instanceof Error && e.message === "ALREADY_PAID"
        ? "ບິນນີ້ຈ່າຍຄົບແລ້ວ"
        : e instanceof Error && e.message === "CANCELLED"
          ? "ບິນນີ້ຖືກຍົກເລີກແລ້ວ"
          : e instanceof AccountingError
            ? e.message
            : "ບັນທຶກບໍ່ສຳເລັດ";
    return { ok: false, error: msg };
  }

  revalidatePath("/wholesale/debtors");
  revalidatePath("/retail/sales");
  revalidatePath("/exec");
  return { ok: true, changeLak };
}
