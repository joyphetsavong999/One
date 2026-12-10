"use server";

import { revalidatePath } from "next/cache";
import { apiSend } from "@/core/api-client";
import type { PaymentInput, PaymentResult } from "@one/domain/sales/inputs";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/sales/sales.service.ts

export type { PaymentInput, PaymentResult } from "@one/domain/sales/inputs";

/** ຮັບຊຳລະໜີ້ຈາກລູກໜີ້ — ຈ່າຍບາງສ່ວນ/ຫຼາຍງວດໄດ້ */
export async function receivePayment(input: PaymentInput): Promise<PaymentResult> {
  const { saleId, ...rest } = input;
  if (!saleId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const r = await apiSend<PaymentResult>("POST", `/sales/${encodeURIComponent(saleId)}/payments`, rest);
  if (r.ok) {
    revalidatePath("/wholesale/debtors");
    revalidatePath("/retail/sales");
    revalidatePath("/exec");
  }
  return r;
}
