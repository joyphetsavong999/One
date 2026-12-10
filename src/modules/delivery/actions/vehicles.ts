"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { CostInput, VehicleInput } from "@one/domain/delivery/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/delivery/vehicles.service.ts

async function done(p: Promise<ActionResult>): Promise<ActionResult> {
  const r = await p;
  if (r.ok) {
    revalidatePath("/delivery", "layout");
    revalidatePath("/accounting", "layout");
  }
  return r;
}

export async function saveVehicle(input: VehicleInput): Promise<ActionResult> {
  return done(apiSend("PUT", "/delivery/vehicles", input));
}

/** ຄ່າໃຊ້ຈ່າຍລົດ → ລົງບັນຊີ Dr ຄ່າຂົນສົ່ງ / Cr ເງິນສົດ ຫຼື ທະນາຄານ */
export async function addVehicleCost(input: CostInput): Promise<ActionResult> {
  return done(apiSend("POST", "/delivery/vehicles/costs", input));
}

/** ລຶບຄ່າໃຊ້ຈ່າຍລົດ (MANAGE) → ກັບລາຍການບັນຊີ */
export async function deleteVehicleCost(id: string): Promise<ActionResult> {
  return done(apiSend("DELETE", `/delivery/vehicles/costs/${encodeURIComponent(id)}`));
}
