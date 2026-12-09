"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiForm, apiSend } from "@/core/api-client";
import type { PurchaseInput, ReceiveInput } from "@one/domain/purchasing/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/purchasing/purchases.service.ts

function revalidate() {
  revalidatePath("/purchasing", "layout");
  revalidatePath("/warehouse", "layout");
  revalidatePath("/master/products");
}

async function done(p: Promise<ActionResult>, extra?: () => void): Promise<ActionResult> {
  const r = await p;
  if (r.ok) (extra ?? revalidate)();
  return r;
}

const id = (s: string) => encodeURIComponent(s);

/** ສ້າງໃບສັ່ງຊື້ → "ລໍຖ້າອະນຸມັດ" */
export async function createPurchase(input: PurchaseInput): Promise<ActionResult> {
  return done(apiSend("POST", "/purchasing/purchases", input));
}

/** ອະນຸມັດ PO (MANAGE) → "ສັ່ງແລ້ວ" + ແຈ້ງເຕືອນສາງ */
export async function approvePurchase(purchaseId: string): Promise<ActionResult> {
  return done(apiSend("POST", `/purchasing/purchases/${id(purchaseId)}/approve`));
}

/** ຮັບເຄື່ອງເຂົ້າສະຕັອກຕາມ PO (ຮັບເປັນງວດໄດ້). ໃຊ້ໄດ້ທັງຈາກແອັບສາງ ແລະແອັບຈັດຊື້ */
export async function receivePurchase(input: { purchaseId: string } & ReceiveInput): Promise<ActionResult> {
  const { purchaseId, ...rest } = input;
  if (!purchaseId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  return done(apiSend("POST", `/purchasing/purchases/${id(purchaseId)}/receive`, rest), () => {
    revalidate();
    revalidatePath("/retail/pos");
  });
}

/** ແນບໃບບິນຜູ້ສະໜອງ (ຮູບ/PDF ≤ 2MB) — FormData: purchaseId, file */
export async function addPurchaseAttachment(formData: FormData): Promise<ActionResult> {
  const purchaseId = String(formData.get("purchaseId") ?? "");
  const file = formData.get("file");
  if (!purchaseId || !(file instanceof File) || file.size === 0) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const form = new FormData();
  form.set("file", file, file.name || "attachment");
  const r = await apiForm<ActionResult>(`/purchasing/purchases/${id(purchaseId)}/attachments`, form);
  if (!r.ok && r.error === "TOO_LARGE") return { ok: false, error: "ໄຟລ໌ໃຫຍ່ເກີນ 2MB" };
  if (r.ok) revalidatePath("/purchasing/purchases");
  return r;
}

export async function deletePurchaseAttachment(attachmentId: string): Promise<ActionResult> {
  return done(apiSend("DELETE", `/purchasing/attachments/${id(attachmentId)}`), () => revalidatePath("/purchasing/purchases"));
}

export async function cancelPurchase(purchaseId: string): Promise<ActionResult> {
  return done(apiSend("POST", `/purchasing/purchases/${id(purchaseId)}/cancel`), () => revalidatePath("/purchasing/purchases"));
}
