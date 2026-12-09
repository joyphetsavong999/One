"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { RequestInput, ToPoInput } from "@one/domain/purchasing/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/purchasing/requests.service.ts

async function done<T extends ActionResult>(p: Promise<T>): Promise<T> {
  const r = await p;
  if (r.ok) {
    revalidatePath("/purchasing", "layout");
    revalidatePath("/warehouse", "layout");
  }
  return r;
}

/** ໃບຂໍຊື້ (ຈາກສາງ ຫຼືຈັດຊື້) — ຈຳນວນເປັນຫົວໜ່ວຍຖານ. ແຈ້ງເຕືອນຝ່າຍຈັດຊື້ */
export async function createPurchaseRequest(input: RequestInput): Promise<ActionResult & { code?: string }> {
  return done(apiSend<ActionResult & { code?: string }>("POST", "/purchasing/requests", input));
}

export async function rejectPurchaseRequest(requestId: string): Promise<ActionResult> {
  return done(apiSend<ActionResult>("POST", `/purchasing/requests/${encodeURIComponent(requestId)}/reject`));
}

/** ຝ່າຍຈັດຊື້ເລືອກຜູ້ສະໜອງ + ລາຄາ → ສ້າງ PO (ລໍຖ້າອະນຸມັດ) ຈາກໃບຂໍຊື້ */
export async function createPurchaseFromRequest(input: { requestId: string } & ToPoInput): Promise<ActionResult & { code?: string }> {
  const { requestId, ...rest } = input;
  if (!requestId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  return done(apiSend<ActionResult & { code?: string }>("POST", `/purchasing/requests/${encodeURIComponent(requestId)}/purchase`, rest));
}
