"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { PeriodInput, PayslipInput } from "@one/domain/hr/schemas";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/hr/payroll.service.ts

async function done<T extends ActionResult>(p: Promise<T>): Promise<T> {
  const r = await p;
  if (r.ok) {
    revalidatePath("/hr", "layout");
    revalidatePath("/accounting", "layout");
  }
  return r;
}

const id = (s: string) => encodeURIComponent(s);

/** ສ້າງຮ່າງເງິນເດືອນຂອງເດືອນ */
export async function createPayrollRun(input: PeriodInput): Promise<ActionResult & { code?: string }> {
  return done(apiSend<ActionResult & { code?: string }>("POST", "/hr/payroll", input));
}

/** ແກ້ເງິນເພີ່ມ / ຫັກ ຂອງສະລິບ (ສະເພາະຮ່າງ) */
export async function updatePayslip(input: { id: string } & PayslipInput): Promise<ActionResult> {
  const { id: slipId, ...rest } = input;
  if (!slipId) return { ok: false, error: "ຈຳນວນບໍ່ຖືກຕ້ອງ" };
  return done(apiSend<ActionResult>("PUT", `/hr/payroll/payslips/${id(slipId)}`, rest));
}

/** ອະນຸມັດ → ລົງບັນຊີເງິນເດືອນຄ້າງຈ່າຍ */
export async function approvePayrollRun(runId: string): Promise<ActionResult> {
  return done(apiSend<ActionResult>("POST", `/hr/payroll/${id(runId)}/approve`));
}

/** ຈ່າຍເງິນເດືອນ → ຕັດເງິນສົດ ຫຼື ທະນາຄານ */
export async function payPayrollRun(input: { id: string; method: "CASH" | "TRANSFER" }): Promise<ActionResult> {
  if (!input?.id) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  return done(apiSend<ActionResult>("POST", `/hr/payroll/${id(input.id)}/pay`, { method: input.method }));
}

export async function deletePayrollRun(runId: string): Promise<ActionResult> {
  return done(apiSend<ActionResult>("DELETE", `/hr/payroll/${id(runId)}`));
}
