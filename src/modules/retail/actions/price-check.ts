"use server";

import { apiFetch } from "@/core/api-client";
import type { PriceCheckResult } from "@one/domain/retail/price-check";

// ໂຕກາງ (BFF): logic ຢູ່ packages/domain/src/retail/price-check.ts. ອ່ານຢ່າງດຽວ (ບໍ່ມີ revalidate)

export type PriceCheckResponse = { ok: true; result: PriceCheckResult } | { ok: false };

/** ຄົ້ນດ້ວຍ barcode / SKU / ຄຳຄົ້ນ ຫຼືເປີດໝວດ. api ກວດສິດ (ສິດຂາຍ ຫຼື retail.priceCheck) */
export async function priceCheck(input: { q?: string; categoryId?: string }): Promise<PriceCheckResponse> {
  const params = new URLSearchParams();
  if (input.q?.trim()) params.set("q", input.q.trim());
  else if (input.categoryId) params.set("categoryId", input.categoryId);
  else return { ok: false };
  const res = await apiFetch(`/retail/price-check?${params}`);
  if (!res.ok) return { ok: false };
  return { ok: true, result: (await res.json()) as PriceCheckResult };
}
