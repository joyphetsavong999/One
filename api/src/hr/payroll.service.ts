import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { nextCode } from "@one/domain/codes";
import { AccountingError, payrollAccrualLines, payrollPaymentLines, postJournal } from "@one/domain/accounting/posting";
import { netPay, unpaidDaysInMonth } from "@one/domain/hr/payroll";
import { payRunSchema, payslipSchema, periodSchema } from "@one/domain/hr/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

const dec = (n: number) => new Prisma.Decimal(n.toFixed(2));

/** ເງິນເດືອນ: ຮ່າງ → ອະນຸມັດ (ລົງບັນຊີຄ້າງຈ່າຍ) → ຈ່າຍ (ຕັດເງິນສົດ/ທະນາຄານ) */
@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService) {}

  /** ສ້າງຮ່າງເງິນເດືອນຂອງເດືອນ: ພະນັກງານທີ່ເຮັດວຽກ ແລະມີເງິນເດືອນ, ຫັກລາບໍ່ຮັບເງິນທີ່ອະນຸມັດແລ້ວ */
  async create(user: ApiUser, input: unknown): Promise<ActionResult & { code?: string }> {
    const parsed = periodSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ເດືອນບໍ່ຖືກຕ້ອງ" };
    const { year, month } = parsed.data;
    if (await this.prisma.payrollRun.findUnique({ where: { year_month: { year, month } } })) return { ok: false, error: "ເດືອນນີ້ຄິດໄລ່ແລ້ວ" };
    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const monthEnd = new Date(Date.UTC(year, month, 0));
    const employees = await this.prisma.employee.findMany({
      where: { status: "ACTIVE", baseSalary: { gt: 0 } },
      include: { leaves: { where: { type: "UNPAID", status: "APPROVED", startDate: { lte: monthEnd }, endDate: { gte: monthStart } } } },
    });
    if (employees.length === 0) return { ok: false, error: "ບໍ່ມີພະນັກງານທີ່ມີເງິນເດືອນ" };
    let code = "";
    await this.prisma.$transaction(async (tx) => {
      code = await nextCode(tx, "PY");
      const run = await tx.payrollRun.create({
        data: {
          code,
          year,
          month,
          createdById: user.id,
          payslips: {
            create: employees.map((e) => {
              const base = Number(e.baseSalary);
              const unpaidDays = unpaidDaysInMonth(e.leaves, year, month);
              return { employeeId: e.id, base: dec(base), unpaidDays: new Prisma.Decimal(unpaidDays), net: dec(netPay({ base, unpaidDays, additions: 0, deductions: 0 })) };
            }),
          },
        },
      });
      await audit(tx, { userId: user.id, action: "hr.payroll.create", refType: "payroll", refId: run.id, detail: { code, year, month, employees: employees.length } });
    });
    return { ok: true, code };
  }

  /** ແກ້ເງິນເພີ່ມ / ຫັກ ຂອງສະລິບ (ສະເພາະຮ່າງ) */
  async updatePayslip(id: string, input: unknown): Promise<ActionResult> {
    const parsed = payslipSchema.safeParse(input);
    if (!parsed.success || !id) return { ok: false, error: "ຈຳນວນບໍ່ຖືກຕ້ອງ" };
    const slip = await this.prisma.payslip.findUnique({ where: { id }, include: { run: true } });
    if (!slip || slip.run.status !== "DRAFT") return { ok: false, error: "ແກ້ໄດ້ສະເພາະຮ່າງ" };
    const net = netPay({ base: Number(slip.base), unpaidDays: Number(slip.unpaidDays), additions: parsed.data.additions, deductions: parsed.data.deductions });
    await this.prisma.payslip.update({
      where: { id: slip.id },
      data: { additions: dec(parsed.data.additions), deductions: dec(parsed.data.deductions), net: dec(net), note: parsed.data.note || null },
    });
    return { ok: true };
  }

  /** ອະນຸມັດ → ລົງບັນຊີ Dr ເງິນເດືອນ / Cr ເງິນເດືອນຄ້າງຈ່າຍ (ວັນທີ = ທ້າຍເດືອນ ຫຼື ມື້ນີ້ ຖ້າຍັງບໍ່ຮອດ) */
  async approve(user: ApiUser, id: string): Promise<ActionResult> {
    const run = await this.prisma.payrollRun.findUnique({ where: { id }, include: { payslips: true } });
    if (!run || run.status !== "DRAFT") return { ok: false, error: "ອະນຸມັດໄດ້ສະເພາະຮ່າງ" };
    const total = Number(run.payslips.reduce((s, p) => s + Number(p.net), 0).toFixed(2));
    const monthEnd = new Date(run.year, run.month, 0, 12);
    const date = monthEnd < new Date() ? monthEnd : new Date();
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.payrollRun.update({ where: { id }, data: { status: "APPROVED", approvedAt: new Date() } });
        await postJournal(tx, { date, refType: "payroll", refId: id, memo: `ເງິນເດືອນ ${String(run.month).padStart(2, "0")}/${run.year} (${run.code})`, userId: user.id, lines: payrollAccrualLines(total) });
        await audit(tx, { userId: user.id, action: "hr.payroll.approve", refType: "payroll", refId: id, detail: { code: run.code, total } });
      });
    } catch (e) {
      return { ok: false, error: e instanceof AccountingError ? e.message : "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }

  /** ຈ່າຍເງິນເດືອນ → Dr ເງິນເດືອນຄ້າງຈ່າຍ / Cr ເງິນສົດ ຫຼື ທະນາຄານ */
  async pay(user: ApiUser, id: string, input: unknown): Promise<ActionResult> {
    const parsed = payRunSchema.safeParse(input);
    if (!parsed.success || !id) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
    const run = await this.prisma.payrollRun.findUnique({ where: { id }, include: { payslips: true } });
    if (!run || run.status !== "APPROVED") return { ok: false, error: "ຕ້ອງອະນຸມັດກ່ອນຈ່າຍ" };
    const total = Number(run.payslips.reduce((s, p) => s + Number(p.net), 0).toFixed(2));
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.payrollRun.update({ where: { id: run.id }, data: { status: "PAID", paidAt: new Date(), method: parsed.data.method } });
        await postJournal(tx, { refType: "payroll", refId: run.id, memo: `ຈ່າຍເງິນເດືອນ ${run.code}`, userId: user.id, lines: payrollPaymentLines(parsed.data.method, total) });
        await audit(tx, { userId: user.id, action: "hr.payroll.pay", refType: "payroll", refId: run.id, detail: { code: run.code, total, method: parsed.data.method } });
      });
    } catch (e) {
      return { ok: false, error: e instanceof AccountingError ? e.message : "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }

  async remove(user: ApiUser, id: string): Promise<ActionResult> {
    const run = await this.prisma.payrollRun.findUnique({ where: { id } });
    if (!run || run.status !== "DRAFT") return { ok: false, error: "ລຶບໄດ້ສະເພາະຮ່າງ" };
    await this.prisma.payrollRun.delete({ where: { id } });
    await audit(this.prisma, { userId: user.id, action: "hr.payroll.delete", refType: "payroll", refId: id, detail: { code: run.code } });
    return { ok: true };
  }
}
