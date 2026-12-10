"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { SaleInput, SaleShippingInput } from "@one/domain/sales/schema";
import type { SaleResult } from "@one/domain/sales/record";
import type { CancelResult, CancelSaleInput, ReturnInput, ReturnResult } from "@one/domain/sales/inputs";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/sales/sales.service.ts

export type { SaleInput, SalePaymentLine, SaleShippingInput } from "@one/domain/sales/schema";
export type { SaleResult } from "@one/domain/sales/record";
export type { CancelResult, CancelSaleInput, ReturnInput, ReturnResult } from "@one/domain/sales/inputs";

const sale = (id: string, op: string) => `/sales/${encodeURIComponent(id)}/${op}`;

function revalidate(paths: string[]) {
  for (const p of paths) revalidatePath(p);
}

/** ຂາຍໃນ POS: ຕ້ອງມີກະເປີດ · ສະຕັອກທີ່ໃບສັ່ງຂາຍຈອງໄວ້ ຂາຍໜ້າຮ້ານບໍ່ໄດ້ */
export async function createSale(input: SaleInput): Promise<SaleResult> {
  const r = await apiSend<SaleResult>("POST", "/retail/sales", input);
  if (r.ok)
    revalidate(["/retail/pos", "/retail/sales", "/wholesale/quotes", "/master/products", "/warehouse/stock", "/wholesale/debtors", "/exec"]);
  return r;
}

/** ແກ້ໄຂຂໍ້ມູນຈັດສົ່ງຍ້ອນຫຼັງ — ກໍລະນີລືມປ້ອນຕອນຂາຍ ບໍ່ຕ້ອງຍົກເລີກບິນ */
export async function updateSaleShipping(id: string, input: SaleShippingInput): Promise<ActionResult> {
  const r = await apiSend<ActionResult>("PUT", sale(id, "shipping"), input);
  if (r.ok) revalidate(["/retail/sales"]);
  return r;
}

/** ຢືນຢັນວ່າສົ່ງເຄື່ອງແລ້ວ — ພະນັກງານຈັດສົ່ງກົດຫຼັງສົ່ງສຳເລັດ */
export async function markSaleDelivered(id: string): Promise<ActionResult> {
  const r = await apiSend<ActionResult>("POST", sale(id, "delivered"));
  if (r.ok) revalidate(["/retail/sales", "/exec"]);
  return r;
}

/** ຮັບຄືນສິນຄ້າບາງລາຍການ → ໃບ RT- (ເຫດຜົນ, ຂອງດີກັບສະຕັອກ / ຂອງເສຍ), ຫຼຸດຍອດບິນ + ຄິດເງິນຄືນ */
export async function returnSaleItems(input: ReturnInput): Promise<ReturnResult> {
  const { saleId, ...rest } = input;
  if (!saleId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const r = await apiSend<ReturnResult>("POST", sale(saleId, "return"), rest);
  if (r.ok) revalidate(["/retail/sales", "/retail/returns", "/retail/report", "/retail/shifts", "/warehouse/stock", "/master/products", "/retail/pos", "/wholesale/debtors", "/exec"]);
  return r;
}

/** ຍົກເລີກບິນ (MANAGE): ເຫດຜົນບັງຄັບ, ມີເງິນຈ່າຍແລ້ວ → ຄືນດ້ວຍ ສົດ (ຕ້ອງມີກະ) / ໂອນ */
export async function cancelSale(input: CancelSaleInput): Promise<CancelResult> {
  const { saleId, ...rest } = input ?? ({} as CancelSaleInput);
  if (!saleId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const r = await apiSend<CancelResult>("POST", sale(saleId, "cancel"), rest);
  if (r.ok)
    revalidate(["/retail/sales", "/retail/shifts", "/retail/report", "/retail/debtors", "/retail/pos", "/master/products", "/warehouse/stock", "/wholesale/orders", "/wholesale/debtors", "/exec"]);
  return r;
}
