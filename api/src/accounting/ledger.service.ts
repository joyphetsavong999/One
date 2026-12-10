import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { nextCode } from "@one/domain/codes";
import { AccountingError, postJournal, supplierPaymentLines } from "@one/domain/accounting/posting";
import { isBalanced, normalize, openingLines } from "@one/domain/accounting/journal";
import {
  accountSchema,
  fiscalPeriodSchema,
  manualEntrySchema,
  openingSchema,
  supplierPaySchema,
} from "@one/domain/accounting/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

const errorOf = (e: unknown, fallback: string) => (e instanceof AccountingError ? e.message : fallback);

/** ບັນທຶກປະຈຳວັນ, ຈ່າຍຜູ້ສະໜອງ, ຍອດຍົກມາ, ງວດ ແລະຜັງບັນຊີ */
@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  /** ຈ່າຍຜູ້ສະໜອງ: Dr ເຈົ້າໜີ້ / Cr ເງິນສົດ ຫຼື ທະນາຄານ */
  async paySupplier(user: ApiUser, input: unknown): Promise<ActionResult & { code?: string }> {
    const parsed = supplierPaySchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { supplierId, purchaseId, method, amount, note } = parsed.data;
    const supplier = await this.prisma.supplier.findUnique({ where: { id: supplierId }, select: { name: true } });
    if (!supplier) return { ok: false, error: "ບໍ່ພົບຜູ້ສະໜອງ" };
    let code = "";
    try {
      await this.prisma.$transaction(async (tx) => {
        code = await nextCode(tx, "PAY");
        const pay = await tx.supplierPayment.create({
          data: {
            code,
            supplierId,
            purchaseId: purchaseId || null,
            method,
            amount: new Prisma.Decimal(amount.toFixed(2)),
            note: note || null,
            userId: user.id,
          },
        });
        await postJournal(tx, {
          refType: "supplierPayment",
          refId: pay.id,
          memo: `ຈ່າຍຜູ້ສະໜອງ ${supplier.name} (${code})`,
          userId: user.id,
          lines: supplierPaymentLines(method, Number(amount.toFixed(2))),
        });
        await audit(tx, { userId: user.id, action: "supplierPayment.create", refType: "supplierPayment", refId: pay.id, detail: { code, supplier: supplier.name, amount } });
      });
    } catch (e) {
      return { ok: false, error: errorOf(e, "ບັນທຶກບໍ່ສຳເລັດ") };
    }
    return { ok: true, code };
  }

  /** ລາຍການບັນທຶກປະຈຳວັນດ້ວຍມື (MANAGE) — ຕ້ອງ Dr = Cr */
  async manualEntry(user: ApiUser, input: unknown): Promise<ActionResult & { code?: string }> {
    const parsed = manualEntrySchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { date, memo, lines } = parsed.data;
    const accounts = await this.prisma.account.findMany({
      where: { id: { in: lines.map((l) => l.accountId) } },
      select: { id: true, code: true, parentId: true },
    });
    const codeOf = new Map(accounts.map((a) => [a.id, a.code]));
    if (lines.some((l) => !codeOf.has(l.accountId))) return { ok: false, error: "ບໍ່ພົບບັນຊີ" };
    if (lines.some((l) => l.debit > 0 && l.credit > 0)) return { ok: false, error: "ແຕ່ລະແຖວໃສ່ Dr ຫຼື Cr ຢ່າງດຽວ" };
    const jl = normalize(lines.map((l) => ({ account: codeOf.get(l.accountId)!, debit: l.debit, credit: l.credit, note: l.note })));
    if (!isBalanced(jl)) return { ok: false, error: "Dr ແລະ Cr ຕ້ອງເທົ່າກັນ" };
    let code = "";
    try {
      await this.prisma.$transaction(async (tx) => {
        const en = await postJournal(tx, { date: new Date(date), source: "MANUAL", memo, userId: user.id, lines: jl });
        code = en?.code ?? "";
        await audit(tx, { userId: user.id, action: "journal.manual", refType: "journal", refId: en?.id, detail: { code, memo } });
      });
    } catch (e) {
      return { ok: false, error: errorOf(e, "ບັນທຶກບໍ່ສຳເລັດ") };
    }
    return { ok: true, code };
  }

  /**
   * ຍອດຍົກມາ (ຄັ້ງດຽວ ຕອນເລີ່ມໃຊ້ບັນຊີ): ສິນຄ້າ = Σ ສະຕັອກ × ຕົ້ນທຶນ, ລູກໜີ້ = Σ ໜີ້ຄ້າງ (ຄິດໃຫ້),
   * ເງິນສົດ / ທະນາຄານ / ເຈົ້າໜີ້ = ໃຫ້ປ້ອນ. ສ່ວນທີ່ເຫຼືອລົງທຶນ (3101)
   */
  async opening(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = openingSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
    if (await this.prisma.journalEntry.findFirst({ where: { source: "OPENING" } })) return { ok: false, error: "ລົງຍອດຍົກມາແລ້ວ" };
    const [products, debts] = await Promise.all([
      this.prisma.product.findMany({ where: { isActive: true }, select: { stockQty: true, costPrice: true } }),
      this.prisma.sale.aggregate({
        where: { status: "COMPLETED", paymentStatus: { in: ["UNPAID", "PARTIAL"] } },
        _sum: { total: true, paidAmount: true },
      }),
    ]);
    const inventory = products.reduce((s, p) => s + Math.max(Number(p.stockQty), 0) * Number(p.costPrice), 0);
    const ar = Number(debts._sum.total ?? 0) - Number(debts._sum.paidAmount ?? 0);
    const lines = openingLines({
      cash: parsed.data.cash,
      bank: parsed.data.bank,
      ar: Number(ar.toFixed(2)),
      inventory: Number(inventory.toFixed(2)),
      ap: parsed.data.ap,
    });
    try {
      await this.prisma.$transaction(async (tx) => {
        const en = await postJournal(tx, {
          date: new Date(parsed.data.date),
          source: "OPENING",
          memo: "ຍອດຍົກມາ (ເລີ່ມໃຊ້ລະບົບບັນຊີ)",
          userId: user.id,
          lines,
        });
        await audit(tx, { userId: user.id, action: "journal.opening", refType: "journal", refId: en?.id, detail: { ...parsed.data, ar, inventory } });
      });
    } catch (e) {
      return { ok: false, error: errorOf(e, "ບັນທຶກບໍ່ສຳເລັດ") };
    }
    return { ok: true };
  }

  /** ປິດງວດ: ລົງ / ແກ້ລາຍການທີ່ວັນທີຢູ່ໃນເດືອນນີ້ບໍ່ໄດ້ອີກ */
  async closePeriod(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = fiscalPeriodSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ງວດບໍ່ຖືກຕ້ອງ" };
    const { year, month } = parsed.data;
    await this.prisma.$transaction(async (tx) => {
      await tx.fiscalPeriod.upsert({
        where: { year_month: { year, month } },
        update: { status: "CLOSED", closedAt: new Date(), closedById: user.id },
        create: { year, month, status: "CLOSED", closedAt: new Date(), closedById: user.id },
      });
      await audit(tx, { userId: user.id, action: "period.close", refType: "period", refId: `${year}-${month}`, detail: { year, month } });
    });
    return { ok: true };
  }

  /** ເປີດງວດຄືນ (MANAGE) — ບັນທຶກລົງ audit log */
  async reopenPeriod(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = fiscalPeriodSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ງວດບໍ່ຖືກຕ້ອງ" };
    const { year, month } = parsed.data;
    await this.prisma.$transaction(async (tx) => {
      await tx.fiscalPeriod.updateMany({ where: { year, month }, data: { status: "OPEN", closedAt: null, closedById: null } });
      await audit(tx, { userId: user.id, action: "period.reopen", refType: "period", refId: `${year}-${month}`, detail: { year, month } });
    });
    return { ok: true };
  }

  /** ເພີ່ມ / ແກ້ໄຂບັນຊີ — ບັນຊີຂອງລະບົບ ແກ້ໄດ້ແຕ່ຊື່ */
  async saveAccount(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = accountSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ລະຫັດບັນຊີເປັນຕົວເລກ 3–6 ຫຼັກ ແລະຕ້ອງມີຊື່" };
    const { id, code, name, type, parentId, isActive } = parsed.data;
    try {
      if (id) {
        const cur = await this.prisma.account.findUnique({ where: { id } });
        if (!cur) return { ok: false, error: "ບໍ່ພົບບັນຊີ" };
        await this.prisma.account.update({
          where: { id },
          data: cur.isSystem ? { name } : { code, name, type, parentId: parentId || null, isActive },
        });
      } else {
        await this.prisma.account.create({ data: { code, name, type, parentId: parentId || null, isActive } });
      }
      await audit(this.prisma, { userId: user.id, action: id ? "account.update" : "account.create", refType: "account", refId: id, detail: { code, name, type } });
    } catch {
      return { ok: false, error: "ລະຫັດບັນຊີນີ້ມີຢູ່ແລ້ວ" };
    }
    return { ok: true };
  }
}
