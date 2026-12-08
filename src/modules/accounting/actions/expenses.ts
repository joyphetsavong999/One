"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { AccountingError, expenseLines, postJournal, reverseRef } from "@/modules/accounting/server";

const expenseSchema = z.object({
  id: z.string().optional(),
  date: z.string().min(1), // yyyy-MM-dd
  accountId: z.string().min(1),
  method: z.enum(["CASH", "TRANSFER"]).default("CASH"),
  amount: z.coerce.number().positive(),
  note: z.string().trim().optional(),
});

export type ExpenseInput = z.input<typeof expenseSchema>;

function revalidate() {
  revalidatePath("/accounting", "layout");
  revalidatePath("/exec/reports");
}

/**
 * ບັນທຶກ / ແກ້ໄຂຄ່າໃຊ້ຈ່າຍ → ລົງບັນຊີອັດຕະໂນມັດ (Dr ຄ່າໃຊ້ຈ່າຍ / Cr ເງິນສົດ ຫຼື ທະນາຄານ).
 * ແກ້ໄຂ = ກັບລາຍການເກົ່າ ແລ້ວລົງໃໝ່ (ປະຫວັດບັນຊີບໍ່ຫາຍ)
 */
export async function saveExpense(input: ExpenseInput): Promise<ActionResult> {
  const session = await requireApp("accounting", "EDIT");
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { id, date, accountId, method, amount, note } = parsed.data;
  const account = await prisma.account.findUnique({ where: { id: accountId } });
  if (!account || account.type !== "EXPENSE") return { ok: false, error: "ກະລຸນາເລືອກບັນຊີຄ່າໃຊ້ຈ່າຍ" };
  const when = new Date(date);
  const data = {
    date: when,
    accountId,
    category: account.name,
    method,
    amount: new Prisma.Decimal(amount.toFixed(2)),
    note: note || null,
  };
  try {
    await prisma.$transaction(async (tx) => {
      const expense = id
        ? await tx.expense.update({ where: { id }, data })
        : await tx.expense.create({ data: { ...data, userId: session.user.id } });
      if (id) await reverseRef(tx, "expense", expense.id, session.user.id, `ແກ້ໄຂຄ່າໃຊ້ຈ່າຍ (ກັບລາຍການເກົ່າ)`);
      await postJournal(tx, {
        date: when,
        refType: "expense",
        refId: expense.id,
        memo: `ຄ່າໃຊ້ຈ່າຍ: ${account.name}${note ? ` — ${note}` : ""}`,
        userId: session.user.id,
        lines: expenseLines(account.code, method, Number(amount.toFixed(2))),
      });
    });
  } catch (e) {
    return { ok: false, error: e instanceof AccountingError ? e.message : "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidate();
  return { ok: true };
}

/** ລຶບຄ່າໃຊ້ຈ່າຍ → ກັບລາຍການບັນຊີ (ປະຫວັດຍັງຢູ່ໃນບັນທຶກປະຈຳວັນ) */
export async function deleteExpense(id: string): Promise<ActionResult> {
  const session = await requireApp("accounting", "MANAGE");
  const expense = await prisma.expense.findUnique({ where: { id } });
  if (!expense) return { ok: false, error: "ບໍ່ພົບລາຍການ" };
  try {
    await prisma.$transaction(async (tx) => {
      await reverseRef(tx, "expense", id, session.user.id, `ລຶບຄ່າໃຊ້ຈ່າຍ: ${expense.category}`);
      await tx.expense.delete({ where: { id } });
      await audit(tx, {
        userId: session.user.id,
        action: "expense.delete",
        refType: "expense",
        refId: id,
        detail: { category: expense.category, amount: Number(expense.amount) },
      });
    });
  } catch (e) {
    return { ok: false, error: e instanceof AccountingError ? e.message : "ລຶບບໍ່ສຳເລັດ" };
  }
  revalidate();
  return { ok: true };
}
