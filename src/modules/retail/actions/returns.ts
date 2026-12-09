"use server";

import { apiFetch, ApiError } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { SaleForReturn } from "@one/domain/retail/returns";

// ໂຕກາງ (BFF): ຊອກບິນສຳລັບຮັບຄືນ — ການຮັບຄືນຈິງໃຊ້ returnSaleItems (modules/sales/actions/sales.ts)

/** ບິນ + ລາຍການທີ່ຍັງຄືນໄດ້ (ຈາກລະຫັດບິນ ຫຼື id). ບໍ່ພົບ → null */
export async function findSaleForReturn(by: { code?: string; id?: string }): Promise<Serialized<SaleForReturn> | null> {
  const q = by.id ? `id=${encodeURIComponent(by.id)}` : `code=${encodeURIComponent(by.code ?? "")}`;
  const res = await apiFetch(`/retail/returns/lookup?${q}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, `API ${res.status}`);
  return (await res.json()) as Serialized<SaleForReturn>;
}
