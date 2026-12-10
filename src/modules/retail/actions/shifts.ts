"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/retail/shifts.service.ts

/** ເປີດກະ: ໃສ່ເງິນທອນຕັ້ງຕົ້ນໃນລິ້ນຊັກ. 1 ຄົນເປີດໄດ້ 1 ກະເທື່ອລະກະ */
export async function openShift(input: { openingCash: number | string }): Promise<ActionResult> {
  const r = await apiSend<ActionResult>("POST", "/retail/shifts", input);
  if (r.ok) revalidatePath("/retail", "layout");
  return r;
}

/** ປິດກະ: ນັບເງິນຈິງໃນລິ້ນຊັກທຽບກັບທີ່ລະບົບຄິດ. ເງິນຂາດ/ເກີນ → ລົງບັນຊີ + ແຈ້ງເຕືອນຜູ້ຈັດການ */
export async function closeShift(input: {
  shiftId: string;
  closingCash: number | string;
  note?: string;
}): Promise<ActionResult & { difference?: number }> {
  const { shiftId, ...rest } = input;
  if (!shiftId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  const r = await apiSend<ActionResult & { difference?: number }>("POST", `/retail/shifts/${encodeURIComponent(shiftId)}/close`, rest);
  if (r.ok) revalidatePath("/retail", "layout");
  return r;
}
