"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { AdjustInput } from "@one/domain/warehouse/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/warehouse/warehouse.service.ts

export async function adjustStock(input: AdjustInput): Promise<ActionResult> {
  const r = await apiSend<ActionResult>("POST", "/warehouse/adjust", input);
  if (r.ok) {
    revalidatePath("/warehouse/stock");
    revalidatePath("/master/products");
    revalidatePath("/retail/pos");
  }
  return r;
}
