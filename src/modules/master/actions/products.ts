"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/master/catalog.service.ts

export type ProductInput = {
  id?: string;
  sku: string;
  barcode?: string;
  name: string;
  size?: string;
  description?: string;
  categoryId: string;
  baseUnitId: string;
  weightPerUnit?: number | string;
  costPrice?: number | string;
  sellPrice?: number | string;
  minStock?: number | string;
  isActive?: boolean;
  image?: string;
  units: {
    unitId: string;
    factor: number | string;
    sellPrice: number | string;
    barcode?: string;
  }[];
};

export async function saveProduct(input: ProductInput): Promise<ActionResult> {
  const r = await apiSend<ActionResult>("PUT", "/master/products", input);
  if (r.ok) {
    revalidatePath("/master/products");
    revalidatePath("/retail/pos");
    revalidatePath("/warehouse/stock");
  }
  return r;
}

/** ມີປະຫວັດເຄື່ອນໄຫວສະຕັອກ → ປິດໃຊ້ງານແທນລຶບ */
export async function deleteProduct(id: string): Promise<ActionResult> {
  const r = await apiSend<ActionResult>("DELETE", `/master/products/${encodeURIComponent(id)}`);
  if (r.ok) revalidatePath("/master/products");
  return r;
}
