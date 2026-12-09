"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { UserAccessInput } from "@one/domain/access/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/access/roles.service.ts (ເຈົ້າຂອງຮ້ານເທົ່ານັ້ນ)

/** ບັນທຶກສິດລາຍຄົນ (ແທນທີ່ທັງໝົດ) */
export async function saveUserAccess(input: { userId: string } & UserAccessInput): Promise<ActionResult> {
  const { userId, ...rest } = input;
  if (!userId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  const r = await apiSend<ActionResult>("PUT", `/access/users/${encodeURIComponent(userId)}/access`, rest);
  if (r.ok) revalidatePath("/access", "layout");
  return r;
}
