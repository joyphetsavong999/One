"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";

const expenseSchema = z.object({
  date: z.string().min(1), // yyyy-MM-dd
  category: z.string().trim().min(1),
  amount: z.coerce.number().positive(),
  note: z.string().trim().optional(),
});

export type ExpenseInput = {
  id?: string;
  date: string;
  category: string;
  amount: number | string;
  note?: string;
};

export async function saveExpense(input: ExpenseInput): Promise<ActionResult> {
  const session = await requireApp("accounting", "EDIT");
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const data = {
    date: new Date(parsed.data.date),
    category: parsed.data.category,
    amount: new Prisma.Decimal(parsed.data.amount.toFixed(2)),
    note: parsed.data.note || null,
  };
  if (input.id) {
    await prisma.expense.update({ where: { id: input.id }, data });
  } else {
    await prisma.expense.create({ data: { ...data, userId: session.user.id } });
  }
  revalidatePath("/accounting/expenses");
  revalidatePath("/exec/reports");
  return { ok: true };
}

export async function deleteExpense(id: string): Promise<ActionResult> {
  await requireApp("accounting", "MANAGE");
  await prisma.expense.delete({ where: { id } });
  revalidatePath("/accounting/expenses");
  revalidatePath("/exec/reports");
  return { ok: true };
}
