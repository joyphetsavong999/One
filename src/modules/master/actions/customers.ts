"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/master/catalog.service.ts

async function done(p: Promise<ActionResult>): Promise<ActionResult> {
  const r = await p;
  if (r.ok) revalidatePath("/master/customers");
  return r;
}

export async function saveCustomer(input: {
  id?: string;
  name: string;
  phone?: string;
  address?: string;
  taxId?: string;
  creditLimit?: number | string;
  priceTier?: string;
  note?: string;
}): Promise<ActionResult> {
  return done(apiSend("PUT", "/master/customers", input));
}

/** ມີປະຫວັດຂາຍ → ປິດໃຊ້ງານແທນລຶບ */
export async function deleteCustomer(customerId: string): Promise<ActionResult> {
  return done(apiSend("DELETE", `/master/customers/${encodeURIComponent(customerId)}`));
}
