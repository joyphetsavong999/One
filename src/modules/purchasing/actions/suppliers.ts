"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { SupplierInput } from "@one/domain/purchasing/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/purchasing/requests.service.ts

async function done(p: Promise<ActionResult>): Promise<ActionResult> {
  const r = await p;
  if (r.ok) revalidatePath("/purchasing/suppliers");
  return r;
}

export async function saveSupplier(input: SupplierInput): Promise<ActionResult> {
  return done(apiSend("PUT", "/purchasing/suppliers", input));
}

/** ມີປະຫວັດ PO → ປິດໃຊ້ງານແທນລຶບ */
export async function deleteSupplier(supplierId: string): Promise<ActionResult> {
  return done(apiSend("DELETE", `/purchasing/suppliers/${encodeURIComponent(supplierId)}`));
}
