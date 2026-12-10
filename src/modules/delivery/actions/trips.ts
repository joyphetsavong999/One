"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiForm, apiSend } from "@/core/api-client";
import type { TripInput } from "@one/domain/delivery/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/delivery/trips.service.ts

function revalidate() {
  revalidatePath("/delivery", "layout");
  revalidatePath("/retail/sales");
  revalidatePath("/warehouse/picking");
}

async function done<T extends ActionResult>(p: Promise<T>): Promise<T> {
  const r = await p;
  if (r.ok) revalidate();
  return r;
}

/** ຈັດຖ້ຽວ: ລົດ + ຄົນຂັບ + ບິນທີ່ລໍຖ້າສົ່ງ → ແຈ້ງເຕືອນຄົນຂັບ */
export async function createTrip(input: TripInput): Promise<ActionResult & { code?: string }> {
  return done(apiSend<ActionResult & { code?: string }>("POST", "/delivery/trips", input));
}

export async function startTrip(tripId: string): Promise<ActionResult> {
  return done(apiSend<ActionResult>("POST", `/delivery/trips/${encodeURIComponent(tripId)}/start`));
}

/** ສົ່ງແລ້ວ (FormData: stopId, receiverName, photo?) — ບິນ → DELIVERED */
export async function deliverStop(formData: FormData): Promise<ActionResult> {
  const stopId = String(formData.get("stopId") ?? "");
  if (!stopId) return { ok: false, error: "ບໍ່ພົບຈຸດສົ່ງ" };
  const form = new FormData();
  form.set("receiverName", String(formData.get("receiverName") ?? ""));
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) form.set("photo", photo, photo.name || "proof");
  const r = await apiForm<ActionResult>(`/delivery/stops/${encodeURIComponent(stopId)}/deliver`, form);
  if (!r.ok && r.error === "TOO_LARGE") return { ok: false, error: "ຮູບໃຫຍ່ເກີນ 2MB" };
  if (r.ok) revalidate();
  return r;
}

/** ສົ່ງບໍ່ສຳເລັດ → ບິນກັບໄປລໍຖ້າຈັດສົ່ງ */
export async function failStop(input: { stopId: string; reason: string }): Promise<ActionResult> {
  if (!input?.stopId) return { ok: false, error: "ກະລຸນາໃສ່ເຫດຜົນ" };
  return done(apiSend<ActionResult>("POST", `/delivery/stops/${encodeURIComponent(input.stopId)}/fail`, { reason: input.reason }));
}

/** ຍົກເລີກຖ້ຽວ (MANAGE) */
export async function cancelTrip(tripId: string): Promise<ActionResult> {
  return done(apiSend<ActionResult>("POST", `/delivery/trips/${encodeURIComponent(tripId)}/cancel`));
}
