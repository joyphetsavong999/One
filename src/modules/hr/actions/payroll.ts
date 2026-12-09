"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { nextCode } from "@/core/codes";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { AccountingError, payrollAccrualLines, payrollPaymentLines, postJournal } from "@/modules/accounting/server";
import { netPay, unpaidDaysInMonth } from "@/modules/hr/lib/payroll";

function revalidate() {
  revalidatePath("/hr", "layout");
  revalidatePath("/accounting", "layout");
}

const dec = (n: number) => new Prisma.Decimal(n.toFixed(2));
const periodSchema = z.object({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12) });

/** ສ້າງຮ່າງເງິນເດືອນຂອງເດືອນ: ພະນັກງານທີ່ເຮັດວຽກ ແລະມີເງິນເດືອນ, ຫັກລາບໍ່ຮັບເງິນທີ່ອະນຸມັດແລ້ວ */
export async function createPayrollRun(input: { year: number; month: number }): Promise<ActionResult & { code?: string }> {
  const session = await requireApp("hr", "MANAGE");
  const parsed = periodSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ເດືອນບໍ່ຖືກຕ້ອງ" };
  const { year, month } = parsed.data;
  if (await prisma.payrollRun.findUnique({ where: { year_month: { year, month } } })) return { ok: false, error: "ເດືອນນີ້ຄິດໄລ່ແລ້ວ" };
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0));
  const employees = await prisma.employee.findMany({
    where: { status: "ACTIVE", baseSalary: { gt: 0 } },
    include: { leaves: { where: { type: "UNPAID", status: "APPROVED", startDate: { lte: monthEnd }, endDate: { gte: monthStart } } } },
  });
  if (employees.length === 0) return { ok: false, error: "ບໍ່ມີພະນັກງານທີ່ມີເງິນເດືອນ" };
  let code = "";
  await prisma.$transaction(async (tx) => {
    code = await nextCode(tx, "PY");
    const run = await tx.payrollRun.create({
      data: {
        code,
        year,
        month,
        createdById: session.user.id,
        payslips: {
          create: employees.map((e) => {
            const base = Number(e.baseSalary);
            const unpaidDays = unpaidDaysInMonth(e.leaves, year, month);
            return { employeeId: e.id, base: dec(base), unpaidDays: new Prisma.Decimal(unpaidDays), net: dec(netPay({ base, unpaidDays, additions: 0, deductions: 0 })) };
          }),
        },
      },
    });
    await audit(tx, { userId: session.user.id, action: "hr.payroll.create", refType: "payroll", refId: run.id, detail: { code, year, month, employees: employees.length } });
  });
  revalidate();
  return { ok: true, code };
}

/** ແກ້ເງິນເພີ່ມ / ຫັກ ຂອງສະລິບ (ສະເພາະຮ່າງ) */
export async function updatePayslip(input: { id: string; additions: number | string; deductions: number | string; note?: string }): Promise<ActionResult> {
  await requireApp("hr", "MANAGE");
  const parsed = z
    .object({ id: z.string().min(1), additions: z.coerce.number().min(0), deductions: z.coerce.number().min(0), note: z.string().trim().max(200).optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຈຳນວນບໍ່ຖືກຕ້ອງ" };
  const slip = await prisma.payslip.findUnique({ where: { id: parsed.data.id }, include: { run: true } });
  if (!slip || slip.run.status !== "DRAFT") return { ok: false, error: "ແກ້ໄດ້ສະເພາະຮ່າງ" };
  const net = netPay({ base: Number(slip.base), unpaidDays: Number(slip.unpaidDays), additions: parsed.data.additions, deductions: parsed.data.deductions });
  await prisma.payslip.update({
    where: { id: slip.id },
    data: { additions: dec(parsed.data.additions), deductions: dec(parsed.data.deductions), net: dec(net), note: parsed.data.note || null },
  });
  revalidate();
  return { ok: true };
}

/** ອະນຸມັດ → ລົງບັນຊີ Dr ເງິນເດືອນ / Cr ເງິນເດືອນຄ້າງຈ່າຍ (ວັນທີ = ທ້າຍເດືອນ ຫຼື ມື້ນີ້ ຖ້າຍັງບໍ່ຮອດ) */
export async function approvePayrollRun(id: string): Promise<ActionResult> {
  const session = await requireApp("hr", "MANAGE");
  const run = await prisma.payrollRun.findUnique({ where: { id }, include: { payslips: true } });
  if (!run || run.status !== "DRAFT") return { ok: false, error: "ອະນຸມັດໄດ້ສະເພາະຮ່າງ" };
  const total = Number(run.payslips.reduce((s, p) => s + Number(p.net), 0).toFixed(2));
  const monthEnd = new Date(run.year, run.month, 0, 12);
  const date = monthEnd < new Date() ? monthEnd : new Date();
  try {
    await prisma.$transaction(async (tx) => {
      await tx.payrollRun.update({ where: { id }, data: { status: "APPROVED", approvedAt: new Date() } });
      await postJournal(tx, { date, refType: "payroll", refId: id, memo: `ເງິນເດືອນ ${String(run.month).padStart(2, "0")}/${run.year} (${run.code})`, userId: session.user.id, lines: payrollAccrualLines(total) });
      await audit(tx, { userId: session.user.id, action: "hr.payroll.approve", refType: "payroll", refId: id, detail: { code: run.code, total } });
    });
  } catch (e) {
    return { ok: false, error: e instanceof AccountingError ? e.message : "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidate();
  return { ok: true };
}

/** ຈ່າຍເງິນເດືອນ → Dr ເງິນເດືອນຄ້າງຈ່າຍ / Cr ເງິນສົດ ຫຼື ທະນາຄານ */
export async function payPayrollRun(input: { id: string; method: "CASH" | "TRANSFER" }): Promise<ActionResult> {
  const session = await requireApp("hr", "MANAGE");
  const parsed = z.object({ id: z.string().min(1), method: z.enum(["CASH", "TRANSFER"]) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  const run = await prisma.payrollRun.findUnique({ where: { id: parsed.data.id }, include: { payslips: true } });
  if (!run || run.status !== "APPROVED") return { ok: false, error: "ຕ້ອງອະນຸມັດກ່ອນຈ່າຍ" };
  const total = Number(run.payslips.reduce((s, p) => s + Number(p.net), 0).toFixed(2));
  try {
    await prisma.$transaction(async (tx) => {
      await tx.payrollRun.update({ where: { id: run.id }, data: { status: "PAID", paidAt: new Date(), method: parsed.data.method } });
      await postJournal(tx, { refType: "payroll", refId: run.id, memo: `ຈ່າຍເງິນເດືອນ ${run.code}`, userId: session.user.id, lines: payrollPaymentLines(parsed.data.method, total) });
      await audit(tx, { userId: session.user.id, action: "hr.payroll.pay", refType: "payroll", refId: run.id, detail: { code: run.code, total, method: parsed.data.method } });
    });
  } catch (e) {
    return { ok: false, error: e instanceof AccountingError ? e.message : "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidate();
  return { ok: true };
}

export async function deletePayrollRun(id: string): Promise<ActionResult> {
  const session = await requireApp("hr", "MANAGE");
  const run = await prisma.payrollRun.findUnique({ where: { id } });
  if (!run || run.status !== "DRAFT") return { ok: false, error: "ລຶບໄດ້ສະເພາະຮ່າງ" };
  await prisma.payrollRun.delete({ where: { id } });
  await audit(prisma, { userId: session.user.id, action: "hr.payroll.delete", refType: "payroll", refId: id, detail: { code: run.code } });
  revalidate();
  return { ok: true };
}
