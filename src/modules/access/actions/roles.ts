"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { RoleInput } from "@one/domain/access/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/access/roles.service.ts (ເຈົ້າຂອງຮ້ານເທົ່ານັ້ນ)

async function done(p: Promise<ActionResult>): Promise<ActionResult> {
  const r = await p;
  if (r.ok) revalidatePath("/access", "layout");
  return r;
}

/** ສ້າງ / ແກ້ໄຂກຸ່ມສິດ (ແທນທີ່ທັງໝົດທຸກຄັ້ງ) */
export async function saveRole(input: RoleInput): Promise<ActionResult> {
  return done(apiSend("PUT", "/access/roles", input));
}

export async function deleteRole(roleId: string): Promise<ActionResult> {
  return done(apiSend("DELETE", `/access/roles/${encodeURIComponent(roleId)}`));
}
