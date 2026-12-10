import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { AccountingError, expenseLines, postJournal, reverseRef } from "@one/domain/accounting/posting";
import { expenseSchema } from "@one/domain/accounting/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ຄ່າໃຊ້ຈ່າຍ → ລົງບັນຊີອັດຕະໂນມັດ (Dr ຄ່າໃຊ້ຈ່າຍ / Cr ເງິນສົດ ຫຼື ທະນາຄານ) */
@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  /** ບັນທຶກ / ແກ້ໄຂ. ແກ້ໄຂ = ກັບລາຍການເກົ່າ ແລ້ວລົງໃໝ່ (ປະຫວັດບັນຊີບໍ່ຫາຍ) */
  async save(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = expenseSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { id, date, accountId, method, amount, note } = parsed.data;
    const account = await this.prisma.account.findUnique({ where: { id: accountId } });
    if (!account || account.type !== "EXPENSE") return { ok: false, error: "ກະລຸນາເລືອກບັນຊີຄ່າໃຊ້ຈ່າຍ" };
    const when = new Date(date);
    const data = {
      date: when,
      accountId,
      category: account.name,
      method,
      amount: new Prisma.Decimal(amount.toFixed(2)),
      note: note || null,
    };
    try {
      await this.prisma.$transaction(async (tx) => {
        const expense = id
          ? await tx.expense.update({ where: { id }, data })
          : await tx.expense.create({ data: { ...data, userId: user.id } });
        if (id) await reverseRef(tx, "expense", expense.id, user.id, `ແກ້ໄຂຄ່າໃຊ້ຈ່າຍ (ກັບລາຍການເກົ່າ)`);
        await postJournal(tx, {
          date: when,
          refType: "expense",
          refId: expense.id,
          memo: `ຄ່າໃຊ້ຈ່າຍ: ${account.name}${note ? ` — ${note}` : ""}`,
          userId: user.id,
          lines: expenseLines(account.code, method, Number(amount.toFixed(2))),
        });
      });
    } catch (e) {
      return { ok: false, error: e instanceof AccountingError ? e.message : "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }

  /** ລຶບ → ກັບລາຍການບັນຊີ (ປະຫວັດຍັງຢູ່ໃນບັນທຶກປະຈຳວັນ) */
  async remove(user: ApiUser, id: string): Promise<ActionResult> {
    const expense = await this.prisma.expense.findUnique({ where: { id } });
    if (!expense) return { ok: false, error: "ບໍ່ພົບລາຍການ" };
    try {
      await this.prisma.$transaction(async (tx) => {
        await reverseRef(tx, "expense", id, user.id, `ລຶບຄ່າໃຊ້ຈ່າຍ: ${expense.category}`);
        await tx.expense.delete({ where: { id } });
        await audit(tx, {
          userId: user.id,
          action: "expense.delete",
          refType: "expense",
          refId: id,
          detail: { category: expense.category, amount: Number(expense.amount) },
        });
      });
    } catch (e) {
      return { ok: false, error: e instanceof AccountingError ? e.message : "ລຶບບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }
}
