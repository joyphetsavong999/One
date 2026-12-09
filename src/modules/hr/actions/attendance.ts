"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/hr/attendance.service.ts

async function done(p: Promise<ActionResult>): Promise<ActionResult> {
  const r = await p;
  if (r.ok) revalidatePath("/hr", "layout");
  return r;
}

/** ລົງເວລາເຂົ້າວຽກ (ຕົນເອງ) — ມື້ລະ 1 ຄັ້ງ */
export async function checkIn(): Promise<ActionResult> {
  return done(apiSend("POST", "/hr/attendance/check-in"));
}

/** ລົງເວລາອອກວຽກ (ຕົນເອງ) */
export async function checkOut(): Promise<ActionResult> {
  return done(apiSend("POST", "/hr/attendance/check-out"));
}
