"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/access/users.service.ts (ເຈົ້າຂອງຮ້ານເທົ່ານັ້ນ)

/** ປ່ຽນ / ຣີເຊັດລະຫັດຜ່ານ — ຜູ້ໃຊ້ຄົນນັ້ນຖືກອອກຈາກລະບົບທຸກເຄື່ອງ (ຍົກເວັ້ນປ່ຽນຂອງຕົນເອງ) */
export async function resetPassword(input: { userId: string; password: string }): Promise<ActionResult> {
  if (!input?.userId) return { ok: false, error: "ລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວ" };
  const r = await apiSend<ActionResult>("POST", `/access/users/${encodeURIComponent(input.userId)}/password`, { password: input.password });
  if (r.ok) revalidatePath("/access", "layout");
  return r;
}
