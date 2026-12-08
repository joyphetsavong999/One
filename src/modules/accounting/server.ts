import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { nextCode } from "@/core/codes";
import { isBalanced, normalize, reverseLines, type JLine } from "@/modules/accounting/lib/journal";

// Public API ຝັ່ງ server ຂອງ module accounting — module ອື່ນລົງບັນຊີຜ່ານ postJournal ເທົ່ານັ້ນ

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

export class AccountingError extends Error {}

async function accountIds(db: Db, codes: string[]): Promise<Map<string, string>> {
  const rows = await db.account.findMany({ where: { code: { in: [...new Set(codes)] } }, select: { id: true, code: true } });
  const map = new Map(rows.map((r) => [r.code, r.id]));
  for (const c of codes) if (!map.has(c)) throw new AccountingError(`ບໍ່ພົບບັນຊີ ${c}`);
  return map;
}

/** ງວດ (ເດືອນ) ຂອງວັນທີນີ້ປິດແລ້ວບໍ່ */
export async function isPeriodClosed(db: Db, date: Date): Promise<boolean> {
  const p = await db.fiscalPeriod.findUnique({
    where: { year_month: { year: date.getFullYear(), month: date.getMonth() + 1 } },
    select: { status: true },
  });
  return p?.status === "CLOSED";
}

/**
 * ລົງບັນທຶກປະຈຳວັນ: Σdebit ຕ້ອງ = Σcredit, ງວດຕ້ອງຍັງເປີດ. ແຖວໃຊ້ລະຫັດບັນຊີ (account = code).
 * ເອີ້ນໃນ transaction ດຽວກັນກັບເຫດການ — ລົງບັນຊີບໍ່ໄດ້ = ເຫດການທັງໝົດຖືກຍົກເລີກ.
 * ທຸກແຖວເປັນ 0 → ບໍ່ສ້າງລາຍການ (ຄືນ null)
 */
export async function postJournal(
  tx: Tx,
  e: {
    date?: Date;
    source?: "AUTO" | "MANUAL" | "OPENING";
    refType?: string;
    refId?: string;
    memo: string;
    userId: string;
    lines: JLine[];
    reversalOfId?: string;
  }
) {
  const lines = normalize(e.lines);
  if (lines.length === 0) return null;
  if (!isBalanced(lines)) throw new AccountingError("ລາຍການບັນຊີບໍ່ສົມດຸນ (Dr ≠ Cr)");
  const date = e.date ?? new Date();
  if (await isPeriodClosed(tx, date)) throw new AccountingError("ງວດບັນຊີຂອງວັນທີນີ້ປິດແລ້ວ");
  const ids = await accountIds(tx, lines.map((l) => l.account));
  return tx.journalEntry.create({
    data: {
      code: await nextCode(tx, "JV"),
      date,
      source: e.source ?? "AUTO",
      refType: e.refType ?? null,
      refId: e.refId ?? null,
      memo: e.memo,
      userId: e.userId,
      reversalOfId: e.reversalOfId ?? null,
      lines: {
        create: lines.map((l) => ({
          accountId: ids.get(l.account)!,
          debit: new Prisma.Decimal(l.debit.toFixed(2)),
          credit: new Prisma.Decimal(l.credit.toFixed(2)),
          note: l.note ?? null,
        })),
      },
    },
  });
}

/** ກັບທຸກລາຍການ (ທີ່ຍັງບໍ່ຖືກກັບ) ຂອງເອກະສານ — ເຊັ່ນ ລຶບຄ່າໃຊ້ຈ່າຍ */
export async function reverseRef(tx: Tx, refType: string, refId: string, userId: string, memo: string) {
  const entries = await tx.journalEntry.findMany({
    where: { refType, refId, reversalOfId: null, reversedBy: null },
    include: { lines: { include: { account: { select: { code: true } } } } },
  });
  for (const en of entries) {
    await postJournal(tx, {
      refType,
      refId,
      memo,
      userId,
      reversalOfId: en.id,
      lines: reverseLines(
        en.lines.map((l) => ({ account: l.account.code, debit: Number(l.debit), credit: Number(l.credit), note: l.note ?? undefined }))
      ),
    });
  }
}

// ຕົວສ້າງແຖວບັນຊີ (pure) ທີ່ module ອື່ນໃຊ້ຄູ່ກັບ postJournal
export {
  cancelLines,
  cashDiffLines,
  expenseLines,
  paymentLines,
  payrollAccrualLines,
  payrollPaymentLines,
  receiptLines,
  returnLines,
  saleLines,
  stockAdjustLines,
  supplierPaymentLines,
} from "@/modules/accounting/lib/journal";
export { ACC } from "@/modules/accounting/lib/accounts";
