"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { SaleResult } from "@one/domain/sales/record";
import type { InvoiceInput } from "@one/domain/wholesale/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/wholesale/orders.service.ts

function revalidate() {
  revalidatePath("/wholesale", "layout");
  revalidatePath("/retail/pos");
  revalidatePath("/retail/sales");
  revalidatePath("/warehouse/stock");
  revalidatePath("/exec");
}

async function done<T extends { ok: boolean }>(p: Promise<T>): Promise<T> {
  const r = await p;
  if (r.ok) revalidate();
  return r;
}

/** ລູກຄ້າຕົກລົງໃບສະເໜີລາຄາ → ຢືນຢັນເປັນໃບສັ່ງຂາຍ: ຈອງສະຕັອກຕັ້ງແຕ່ຕອນນີ້ */
export async function createSalesOrderFromQuote(quoteId: string): Promise<ActionResult & { code?: string }> {
  return done(apiSend<ActionResult & { code?: string }>("POST", `/wholesale/quotes/${encodeURIComponent(quoteId)}/order`));
}

/** ອອກບິນ (ສົ່ງເປັນງວດໄດ້) ຈາກໃບສັ່ງຂາຍ */
export async function invoiceSalesOrder(input: InvoiceInput): Promise<SaleResult> {
  const { orderId, ...rest } = input;
  if (!orderId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  return done(apiSend<SaleResult>("POST", `/wholesale/orders/${encodeURIComponent(orderId)}/invoice`, rest));
}

/** ຍົກເລີກໃບສັ່ງຂາຍ: ປ່ອຍສະຕັອກທີ່ຈອງໄວ້ (ສ່ວນທີ່ອອກບິນແລ້ວ ບໍ່ກະທົບ) */
export async function cancelSalesOrder(id: string): Promise<ActionResult> {
  return done(apiSend<ActionResult>("POST", `/wholesale/orders/${encodeURIComponent(id)}/cancel`));
}
