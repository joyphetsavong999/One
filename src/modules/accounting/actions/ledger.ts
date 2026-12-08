"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { nextCode } from "@/core/codes";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { AccountingError, postJournal, supplierPaymentLines } from "@/modules/accounting/server";
import { isBalanced, normalize, openingLines } from "@/modules/accounting/lib/journal";

function revalidate() {
  revalidatePath("/accounting", "layout");
  revalidatePath("/exec", "layout");
}

const errorOf = (e: unknown, fallback: string) => (e instanceof AccountingError ? e.message : fallback);

// ─────────────── ຈ່າຍເງິນຜູ້ສະໜອງ ───────────────

const payScheme = z.object({
  supplierId: z.string().min(1),
  purchaseId: z.string().optional(),
  method: z.enum(["CASH", "TRANSFER"]),
  amount: z.coerce.number().positive(),
  note: z.string().trim().max(200).optional(),
});

/** ຈ່າຍຜູ້ສະໜອງ: Dr ເຈົ້າໜີ້ / Cr ເງິນສົດ ຫຼື ທະນາຄານ */
export async function paySupplier(input: z.input<typeof payScheme>): Promise<ActionResult & { code?: string }> {
  const session = await requireApp("accounting", "EDIT");
  const parsed = payScheme.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { supplierId, purchaseId, method, amount, note } = parsed.data;
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId }, select: { name: true } });
  if (!supplier) return { ok: false, error: "ບໍ່ພົບຜູ້ສະໜອງ" };
  let code = "";
  try {
    await prisma.$transaction(async (tx) => {
      code = await nextCode(tx, "PAY");
      const pay = await tx.supplierPayment.create({
        data: {
          code,
          supplierId,
          purchaseId: purchaseId || null,
          method,
          amount: new Prisma.Decimal(amount.toFixed(2)),
          note: note || null,
          userId: session.user.id,
        },
      });
      await postJournal(tx, {
        refType: "supplierPayment",
        refId: pay.id,
        memo: `ຈ່າຍຜູ້ສະໜອງ ${supplier.name} (${code})`,
        userId: session.user.id,
        lines: supplierPaymentLines(method, Number(amount.toFixed(2))),
      });
      await audit(tx, { userId: session.user.id, action: "supplierPayment.create", refType: "supplierPayment", refId: pay.id, detail: { code, supplier: supplier.name, amount } });
    });
  } catch (e) {
    return { ok: false, error: errorOf(e, "ບັນທຶກບໍ່ສຳເລັດ") };
  }
  revalidate();
  return { ok: true, code };
}

// ─────────────── ບັນທຶກປະຈຳວັນດ້ວຍມື ───────────────

const manualSchema = z.object({
  date: z.string().min(1),
  memo: z.string().trim().min(1).max(300),
  lines: z
    .array(
      z.object({
        accountId: z.string().min(1),
        debit: z.coerce.number().min(0),
        credit: z.coerce.number().min(0),
        note: z.string().trim().max(200).optional(),
      })
    )
    .min(2),
});

/** ລາຍການບັນທຶກປະຈຳວັນດ້ວຍມື (ສິດ MANAGE ໃນແອັບບັນຊີ) — ຕ້ອງ Dr = Cr */
export async function createManualEntry(input: z.input<typeof manualSchema>): Promise<ActionResult & { code?: string }> {
  const session = await requireApp("accounting", "MANAGE");
  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { date, memo, lines } = parsed.data;
  const accounts = await prisma.account.findMany({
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
    await prisma.$transaction(async (tx) => {
      const en = await postJournal(tx, { date: new Date(date), source: "MANUAL", memo, userId: session.user.id, lines: jl });
      code = en?.code ?? "";
      await audit(tx, { userId: session.user.id, action: "journal.manual", refType: "journal", refId: en?.id, detail: { code, memo } });
    });
  } catch (e) {
    return { ok: false, error: errorOf(e, "ບັນທຶກບໍ່ສຳເລັດ") };
  }
  revalidate();
  return { ok: true, code };
}

// ─────────────── ຍອດຍົກມາ ───────────────

/**
 * ຍອດຍົກມາ (ເຮັດຄັ້ງດຽວ ຕອນເລີ່ມໃຊ້ບັນຊີ): ສິນຄ້າ = Σ ສະຕັອກ × ຕົ້ນທຶນ, ລູກໜີ້ = Σ ໜີ້ຄ້າງ (ຄິດໃຫ້),
 * ເງິນສົດ / ທະນາຄານ / ເຈົ້າໜີ້ = ໃຫ້ປ້ອນ. ສ່ວນທີ່ເຫຼືອລົງທຶນ (3101)
 */
export async function postOpeningBalance(input: { date: string; cash: number | string; bank: number | string; ap: number | string }): Promise<ActionResult> {
  const session = await requireApp("accounting", "MANAGE");
  const parsed = z
    .object({ date: z.string().min(1), cash: z.coerce.number().min(0), bank: z.coerce.number().min(0), ap: z.coerce.number().min(0) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  if (await prisma.journalEntry.findFirst({ where: { source: "OPENING" } })) return { ok: false, error: "ລົງຍອດຍົກມາແລ້ວ" };
  const [products, debts] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, select: { stockQty: true, costPrice: true } }),
    prisma.sale.aggregate({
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
    await prisma.$transaction(async (tx) => {
      const en = await postJournal(tx, {
        date: new Date(parsed.data.date),
        source: "OPENING",
        memo: "ຍອດຍົກມາ (ເລີ່ມໃຊ້ລະບົບບັນຊີ)",
        userId: session.user.id,
        lines,
      });
      await audit(tx, { userId: session.user.id, action: "journal.opening", refType: "journal", refId: en?.id, detail: { ...parsed.data, ar, inventory } });
    });
  } catch (e) {
    return { ok: false, error: errorOf(e, "ບັນທຶກບໍ່ສຳເລັດ") };
  }
  revalidate();
  return { ok: true };
}

// ─────────────── ປິດ / ເປີດງວດ ───────────────

const periodSchema = z.object({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12) });

/** ປິດງວດ: ລົງ / ແກ້ລາຍການທີ່ວັນທີຢູ່ໃນເດືອນນີ້ບໍ່ໄດ້ອີກ */
export async function closePeriod(input: { year: number; month: number }): Promise<ActionResult> {
  const session = await requireApp("accounting", "MANAGE");
  const parsed = periodSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ງວດບໍ່ຖືກຕ້ອງ" };
  const { year, month } = parsed.data;
  await prisma.$transaction(async (tx) => {
    await tx.fiscalPeriod.upsert({
      where: { year_month: { year, month } },
      update: { status: "CLOSED", closedAt: new Date(), closedById: session.user.id },
      create: { year, month, status: "CLOSED", closedAt: new Date(), closedById: session.user.id },
    });
    await audit(tx, { userId: session.user.id, action: "period.close", refType: "period", refId: `${year}-${month}`, detail: { year, month } });
  });
  revalidate();
  return { ok: true };
}

/** ເປີດງວດຄືນ (ສະເພາະເຈົ້າຂອງຮ້ານ ຫຼືຜູ້ມີສິດ MANAGE) — ບັນທຶກລົງ audit log */
export async function reopenPeriod(input: { year: number; month: number }): Promise<ActionResult> {
  const session = await requireApp("accounting", "MANAGE");
  const parsed = periodSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ງວດບໍ່ຖືກຕ້ອງ" };
  const { year, month } = parsed.data;
  await prisma.$transaction(async (tx) => {
    await tx.fiscalPeriod.updateMany({ where: { year, month }, data: { status: "OPEN", closedAt: null, closedById: null } });
    await audit(tx, { userId: session.user.id, action: "period.reopen", refType: "period", refId: `${year}-${month}`, detail: { year, month } });
  });
  revalidate();
  return { ok: true };
}

// ─────────────── ຜັງບັນຊີ ───────────────

const accountSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().regex(/^\d{3,6}$/),
  name: z.string().trim().min(1).max(100),
  type: z.enum(["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]),
  parentId: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

/** ເພີ່ມ / ແກ້ໄຂບັນຊີ — ບັນຊີຂອງລະບົບ ແກ້ໄດ້ແຕ່ຊື່ */
export async function saveAccount(input: z.input<typeof accountSchema>): Promise<ActionResult> {
  const session = await requireApp("accounting", "MANAGE");
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ລະຫັດບັນຊີເປັນຕົວເລກ 3–6 ຫຼັກ ແລະຕ້ອງມີຊື່" };
  const { id, code, name, type, parentId, isActive } = parsed.data;
  try {
    if (id) {
      const cur = await prisma.account.findUnique({ where: { id } });
      if (!cur) return { ok: false, error: "ບໍ່ພົບບັນຊີ" };
      await prisma.account.update({
        where: { id },
        data: cur.isSystem ? { name } : { code, name, type, parentId: parentId || null, isActive },
      });
    } else {
      await prisma.account.create({ data: { code, name, type, parentId: parentId || null, isActive } });
    }
    await audit(prisma, { userId: session.user.id, action: id ? "account.update" : "account.create", refType: "account", refId: id, detail: { code, name, type } });
  } catch {
    return { ok: false, error: "ລະຫັດບັນຊີນີ້ມີຢູ່ແລ້ວ" };
  }
  revalidate();
  return { ok: true };
}
