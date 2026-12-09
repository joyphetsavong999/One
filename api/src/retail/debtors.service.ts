import { Injectable } from "@nestjs/common";
import { audit } from "@one/domain/audit";
import { AccountingError } from "@one/domain/accounting/posting";
import { getExchangeRates } from "@one/domain/settings";
import { getOpenShift } from "@one/domain/retail/shift";
import { allocateFifo, splitForeign } from "@one/domain/sales/allocate";
import { applySalePayment } from "@one/domain/sales/payment";
import { collectDebtSchema, type CollectDebtResult } from "@one/domain/retail/collect";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

const ERRORS: Record<string, string> = {
  BAD_BILLS: "ບິນທີ່ເລືອກບໍ່ແມ່ນໜີ້ຄ້າງຂອງລູກຄ້ານີ້",
  NO_DEBT: "ລູກຄ້ານີ້ບໍ່ມີໜີ້ຄ້າງ",
  TRANSFER_OVER: "ເງິນໂອນເກີນຍອດຄ້າງ — ໂອນຕ້ອງບໍ່ເກີນຍອດທີ່ເລືອກ",
};

/**
 * ຮັບຊຳລະໜີ້ລູກຄ້າໜ້າຮ້ານ: ຕັດບິນເກົ່າສຸດກ່ອນ (ຫຼືສະເພາະບິນທີ່ເລືອກ) ໃນ transaction ດຽວ.
 * ເງິນສົດຕ້ອງມີກະເປີດ (ນັບເຂົ້າກະ). ໂອນຫ້າມເກີນຍອດຄ້າງ. ເງິນສົດເກີນ → ທອນ
 */
@Injectable()
export class DebtorsService {
  constructor(private readonly prisma: PrismaService) {}

  async collect(user: ApiUser, customerId: string, input: unknown): Promise<CollectDebtResult> {
    const parsed = collectDebtSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { method, currency, amountReceived, note, saleIds } = parsed.data;

    if (method === "CASH" && !(await getOpenShift(this.prisma, user.id))) {
      return { ok: false, error: "ກະລຸນາເປີດກະກ່ອນຮັບເງິນສົດ" };
    }
    let exchangeRate: number | null = null;
    let amountLak = amountReceived;
    if (currency !== "LAK") {
      exchangeRate = (await getExchangeRates(this.prisma))[currency];
      if (!exchangeRate) return { ok: false, error: "ຍັງບໍ່ຕັ້ງເຣດແລກປ່ຽນ" };
      amountLak = amountReceived * exchangeRate;
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const where = {
            customerId,
            channel: "RETAIL" as const,
            status: "COMPLETED" as const,
            paymentStatus: { in: ["UNPAID" as const, "PARTIAL" as const] },
            ...(saleIds ? { id: { in: saleIds } } : {}),
          };
          const ids = (await tx.sale.findMany({ where, select: { id: true } })).map((s) => s.id);
          if (saleIds && ids.length !== new Set(saleIds).size) throw new Error("BAD_BILLS");
          if (ids.length === 0) throw new Error("NO_DEBT");
          // ລັອກບິນ (ຮຽງ id ກັນ deadlock) ແລ້ວອ່ານຍອດໃໝ່ — 2 ຄົນເກັບພ້ອມກັນ ບໍ່ຕັດເກີນ
          await tx.$queryRaw`SELECT id FROM sales WHERE id = ANY(${ids.sort()}) ORDER BY id FOR UPDATE`;
          const bills = await tx.sale.findMany({
            where: { ...where, id: { in: ids } },
            select: { id: true, code: true, createdAt: true, total: true, paidAmount: true },
          });
          const open = bills
            .map((b) => ({ ...b, outstanding: Number(b.total) - Number(b.paidAmount) }))
            .filter((b) => b.outstanding > 0.005);
          if (open.length === 0) throw new Error("NO_DEBT");

          const plan = allocateFifo(
            open.map((b) => ({ saleId: b.id, createdAt: b.createdAt, outstanding: b.outstanding })),
            amountLak
          );
          if (method === "TRANSFER" && plan.change > 0.005) throw new Error("TRANSFER_OVER");
          const foreign =
            currency !== "LAK" ? splitForeign(plan.allocations.map((a) => a.amount), amountLak, amountReceived) : null;

          const allocations: { saleId: string; code: string; amount: number; status: "PAID" | "PARTIAL" }[] = [];
          for (const [i, a] of plan.allocations.entries()) {
            const bill = open.find((b) => b.id === a.saleId)!;
            const { status } = await applySalePayment(tx, {
              sale: bill,
              userId: user.id,
              method,
              currency,
              amountLak: a.amount,
              amountForeign: foreign ? foreign[i] : null,
              exchangeRate,
              note: note ?? null,
            });
            allocations.push({ saleId: bill.id, code: bill.code, amount: a.amount, status });
          }
          await audit(tx, {
            userId: user.id,
            action: "debt.collect",
            refType: "customer",
            refId: customerId,
            detail: { method, currency, amountReceived, amountLak, changeLak: plan.change, allocations: allocations.map(({ code, amount }) => ({ code, amount })) },
          });
          return { ok: true as const, allocations, changeLak: plan.change };
        },
        { timeout: 60_000, maxWait: 10_000 }
      );
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      return { ok: false, error: ERRORS[m] ?? (e instanceof AccountingError ? e.message : "ບັນທຶກບໍ່ສຳເລັດ") };
    }
  }
}
