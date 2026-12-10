"use server";

import { revalidatePath } from "next/cache";
import { apiSend } from "@/core/api-client";
import type { QuickCustomerInput, QuickCustomerResult } from "@one/domain/retail/customers";

// ໂຕກາງ (BFF): logic ຢູ່ packages/domain/src/retail/customers.ts

/** ເພີ່ມລູກຄ້າໃໝ່ຈາກ POS (ລາຄາຍ່ອຍ, ວົງເງິນ 0). ເບີຊ້ຳ → ໄດ້ຄົນເດີມ (created: false) */
export async function addPosCustomer(input: QuickCustomerInput): Promise<QuickCustomerResult> {
  const r = await apiSend<QuickCustomerResult>("POST", "/retail/customers", input);
  if (r.ok && r.created) for (const p of ["/retail/pos", "/master/customers", "/wholesale/quotes"]) revalidatePath(p);
  return r;
}
