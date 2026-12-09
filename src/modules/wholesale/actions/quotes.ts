"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { QuoteInput } from "@one/domain/wholesale/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/wholesale/quotes.service.ts

export async function createQuotation(input: QuoteInput): Promise<ActionResult> {
  const r = await apiSend<ActionResult>("POST", "/wholesale/quotes", input);
  if (r.ok) revalidatePath("/wholesale/quotes");
  return r;
}

export async function cancelQuotation(id: string): Promise<ActionResult> {
  const r = await apiSend<ActionResult>("POST", `/wholesale/quotes/${encodeURIComponent(id)}/cancel`);
  if (r.ok) revalidatePath("/wholesale/quotes");
  return r;
}
