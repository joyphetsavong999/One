"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { LeaveInput } from "@one/domain/hr/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/hr/leave.service.ts

async function done(p: Promise<ActionResult>): Promise<ActionResult> {
  const r = await p;
  if (r.ok) revalidatePath("/hr", "layout");
  return r;
}

/** ຂໍລາພັກ (ຕົນເອງ) → ແຈ້ງເຕືອນຜູ້ມີສິດ MANAGE ໃນ HR */
export async function requestLeave(input: LeaveInput): Promise<ActionResult> {
  return done(apiSend("POST", "/hr/leave", input));
}

/** ອະນຸມັດ / ບໍ່ອະນຸມັດ (MANAGE) → ແຈ້ງເຕືອນຜູ້ຂໍ */
export async function decideLeave(input: { id: string; approve: boolean }): Promise<ActionResult> {
  if (!input?.id) return { ok: false, error: "ຄຳຂໍນີ້ພິຈາລະນາແລ້ວ" };
  return done(apiSend("POST", `/hr/leave/${encodeURIComponent(input.id)}/decide`, { approve: input.approve }));
}
