"use server";

import { revalidatePath } from "next/cache";
import { apiFetch, apiSend, ApiError } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { RetailDebtor } from "@one/domain/retail/debtors";
import type { CollectDebtInput, CollectDebtResult } from "@one/domain/retail/collect";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/retail/debtors.service.ts

/** ລູກຄ້າ 1 ຄົນ: ບິນໜ້າຮ້ານທີ່ຄ້າງ + ປະຫວັດຊຳລະ. ບໍ່ພົບ → null */
export async function getRetailDebtor(customerId: string): Promise<Serialized<RetailDebtor> | null> {
  const res = await apiFetch(`/retail/debtors/${encodeURIComponent(customerId)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, `API ${res.status}`);
  return (await res.json()) as Serialized<RetailDebtor>;
}

/** ຮັບຊຳລະ: ບິນທີ່ເລືອກ ຫຼືທຸກບິນທີ່ຄ້າງ ເກົ່າສຸດກ່ອນ. ເງິນສົດຕ້ອງມີກະເປີດ */
export async function collectDebt(customerId: string, input: CollectDebtInput): Promise<CollectDebtResult> {
  const r = await apiSend<CollectDebtResult>("POST", `/retail/debtors/${encodeURIComponent(customerId)}/payments`, input);
  if (r.ok) {
    for (const p of ["/retail/debtors", "/retail/sales", "/retail/shifts", "/retail/report", "/wholesale/debtors", "/exec"]) revalidatePath(p);
  }
  return r;
}
