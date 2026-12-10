"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { SaveCountInput, StartCountInput } from "@one/domain/warehouse/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/warehouse/warehouse.service.ts

function revalidate() {
  revalidatePath("/warehouse", "layout");
  revalidatePath("/master/products");
  revalidatePath("/retail/pos");
}

const path = (id: string, op: string) => `/warehouse/counts/${encodeURIComponent(id)}/${op}`;

/** ເລີ່ມຮອບນັບ: snapshot ສະຕັອກໃນລະບົບຂອງສິນຄ້າທີ່ເປີດໃຊ້ (ທັງໝົດ ຫຼື ໝວດດຽວ) */
export async function startStockCount(input: StartCountInput): Promise<ActionResult & { id?: string }> {
  const r = await apiSend<ActionResult & { id?: string }>("POST", "/warehouse/counts", input);
  if (r.ok) revalidate();
  return r;
}

/** ບັນທຶກຈຳນວນນັບໄດ້ (ບັນທຶກເທື່ອລະໜ້ອຍໄດ້ ລະຫວ່າງນັບ) */
export async function saveCountedQty(input: SaveCountInput): Promise<ActionResult> {
  const { countId, ...rest } = input;
  if (!countId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  const r = await apiSend<ActionResult>("POST", path(countId, "save"), rest);
  if (r.ok) revalidatePath(`/warehouse/counts/${countId}`);
  return r;
}

/** ປັບສະຕັອກຕາມຈຳນວນນັບ (ສິດ MANAGE ໃນແອັບສາງ) */
export async function postStockCount(countId: string): Promise<ActionResult & { adjusted?: number }> {
  const r = await apiSend<ActionResult & { adjusted?: number }>("POST", path(countId, "post"));
  if (r.ok) revalidate();
  return r;
}

export async function cancelStockCount(countId: string): Promise<ActionResult> {
  const r = await apiSend<ActionResult>("POST", path(countId, "cancel"));
  if (r.ok) revalidate();
  return r;
}
