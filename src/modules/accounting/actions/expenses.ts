"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { ExpenseInput } from "@one/domain/accounting/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/accounting/expenses.service.ts
// ໝາຍເຫດ: ໄຟລ໌ "use server" export ໄດ້ແຕ່ async function — type ໃຫ້ import ຈາກ @one/domain

async function done(p: Promise<ActionResult>): Promise<ActionResult> {
  const r = await p;
  if (r.ok) {
    revalidatePath("/accounting", "layout");
    revalidatePath("/exec/reports");
  }
  return r;
}

/** ບັນທຶກ / ແກ້ໄຂຄ່າໃຊ້ຈ່າຍ → ລົງບັນຊີອັດຕະໂນມັດ (ແກ້ໄຂ = ກັບລາຍການເກົ່າ ແລ້ວລົງໃໝ່) */
export async function saveExpense(input: ExpenseInput): Promise<ActionResult> {
  return done(apiSend("PUT", "/accounting/expenses", input));
}

/** ລຶບຄ່າໃຊ້ຈ່າຍ → ກັບລາຍການບັນຊີ */
export async function deleteExpense(id: string): Promise<ActionResult> {
  return done(apiSend("DELETE", `/accounting/expenses/${encodeURIComponent(id)}`));
}
