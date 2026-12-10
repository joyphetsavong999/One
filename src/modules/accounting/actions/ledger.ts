"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type {
  AccountInput,
  FiscalPeriodInput,
  ManualEntryInput,
  OpeningInput,
  SupplierPayInput,
} from "@one/domain/accounting/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/accounting/ledger.service.ts

async function done<T extends ActionResult>(p: Promise<T>): Promise<T> {
  const r = await p;
  if (r.ok) {
    revalidatePath("/accounting", "layout");
    revalidatePath("/exec", "layout");
  }
  return r;
}

/** ຈ່າຍຜູ້ສະໜອງ: Dr ເຈົ້າໜີ້ / Cr ເງິນສົດ ຫຼື ທະນາຄານ */
export async function paySupplier(input: SupplierPayInput): Promise<ActionResult & { code?: string }> {
  return done(apiSend<ActionResult & { code?: string }>("POST", "/accounting/supplier-payments", input));
}

/** ລາຍການບັນທຶກປະຈຳວັນດ້ວຍມື (MANAGE) — ຕ້ອງ Dr = Cr */
export async function createManualEntry(input: ManualEntryInput): Promise<ActionResult & { code?: string }> {
  return done(apiSend<ActionResult & { code?: string }>("POST", "/accounting/journal", input));
}

/** ຍອດຍົກມາ (ຄັ້ງດຽວ ຕອນເລີ່ມໃຊ້ບັນຊີ) */
export async function postOpeningBalance(input: OpeningInput): Promise<ActionResult> {
  return done(apiSend<ActionResult>("POST", "/accounting/opening", input));
}

/** ປິດງວດ */
export async function closePeriod(input: FiscalPeriodInput): Promise<ActionResult> {
  return done(apiSend<ActionResult>("POST", "/accounting/periods/close", input));
}

/** ເປີດງວດຄືນ (MANAGE) */
export async function reopenPeriod(input: FiscalPeriodInput): Promise<ActionResult> {
  return done(apiSend<ActionResult>("POST", "/accounting/periods/reopen", input));
}

/** ເພີ່ມ / ແກ້ໄຂບັນຊີ — ບັນຊີຂອງລະບົບ ແກ້ໄດ້ແຕ່ຊື່ */
export async function saveAccount(input: AccountInput): Promise<ActionResult> {
  return done(apiSend<ActionResult>("PUT", "/accounting/accounts", input));
}
