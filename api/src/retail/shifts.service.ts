import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { notify } from "@one/domain/notify";
import { nextCode } from "@one/domain/codes";
import { canApp } from "@one/domain/access/permissions";
import { postJournal } from "@one/domain/accounting/posting";
import { cashDiffLines } from "@one/domain/accounting/journal";
import { computeShiftSummary, getOpenShift } from "@one/domain/retail/shift";
import { shiftDifference } from "@one/domain/retail/summary";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

const money = z.coerce.number().min(0).max(1e13);

/** ກະເງິນສົດ */
@Injectable()
export class ShiftsService {
  constructor(private readonly prisma: PrismaService) {}

  /** ເປີດກະ: ໃສ່ເງິນທອນຕັ້ງຕົ້ນໃນລິ້ນຊັກ. 1 ຄົນເປີດໄດ້ 1 ກະເທື່ອລະກະ */
  async open(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = z.object({ openingCash: money }).safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຈຳນວນເງິນບໍ່ຖືກຕ້ອງ" };
    try {
      await this.prisma.$transaction(async (tx) => {
        if (await getOpenShift(tx, user.id)) throw new Error("ALREADY_OPEN");
        const shift = await tx.cashShift.create({
          data: {
            code: await nextCode(tx, "SH"),
            userId: user.id,
            openingCash: new Prisma.Decimal(parsed.data.openingCash.toFixed(2)),
          },
        });
        await audit(tx, {
          userId: user.id,
          action: "shift.open",
          refType: "cashShift",
          refId: shift.id,
          detail: { code: shift.code, openingCash: parsed.data.openingCash },
        });
      });
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error && e.message === "ALREADY_OPEN" ? "ທ່ານມີກະທີ່ເປີດຢູ່ແລ້ວ" : "ເປີດກະບໍ່ສຳເລັດ",
      };
    }
    return { ok: true };
  }

  /**
   * ປິດກະ: ນັບເງິນຈິງໃນລິ້ນຊັກ (LAK, ເງິນຕ່າງປະເທດແປງເປັນກີບ) ທຽບກັບທີ່ລະບົບຄິດ.
   * ປິດກະຂອງຕົນເອງ ຫຼື ຜູ້ທີ່ມີສິດ MANAGE ໃນແອັບຂາຍໜ້າຮ້ານ ປິດແທນໄດ້. ເງິນຂາດ/ເກີນ → ແຈ້ງເຕືອນຜູ້ຈັດການ
   */
  async close(user: ApiUser, input: unknown): Promise<ActionResult & { difference?: number }> {
    const parsed = z
      .object({ shiftId: z.string().min(1), closingCash: money, note: z.string().trim().max(300).optional() })
      .safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
    const { shiftId, closingCash, note } = parsed.data;

    const shift = await this.prisma.cashShift.findUnique({ where: { id: shiftId } });
    if (!shift || shift.status !== "OPEN") return { ok: false, error: "ກະນີ້ປິດແລ້ວ ຫຼືບໍ່ພົບ" };
    if (shift.userId !== user.id && !canApp(user.access, "retail", "MANAGE")) {
      return { ok: false, error: "ປິດໄດ້ສະເພາະກະຂອງຕົນເອງ" };
    }

    const closedAt = new Date();
    let difference = 0;
    await this.prisma.$transaction(async (tx) => {
      const summary = await computeShiftSummary(tx, { ...shift, closedAt });
      difference = shiftDifference(summary.expectedCash, closingCash);
      await tx.cashShift.update({
        where: { id: shift.id },
        data: {
          status: "CLOSED",
          closedAt,
          expectedCash: new Prisma.Decimal(summary.expectedCash.toFixed(2)),
          closingCash: new Prisma.Decimal(closingCash.toFixed(2)),
          note: note || null,
        },
      });
      await audit(tx, {
        userId: user.id,
        action: "shift.close",
        refType: "cashShift",
        refId: shift.id,
        detail: { code: shift.code, expectedCash: summary.expectedCash, closingCash, difference },
      });
      if (difference !== 0) {
        // ລົງບັນຊີ: ເງິນສົດຂາດ / ເກີນ
        await postJournal(tx, {
          refType: "shift",
          refId: shift.id,
          memo: `ເງິນສົດຂາດ/ເກີນ ກະ ${shift.code}`,
          userId: user.id,
          lines: cashDiffLines(difference),
        });
        await notify(tx, {
          app: "retail",
          level: "MANAGE",
          type: "shift.diff",
          subject: shift.code,
          link: "/retail/shifts",
        });
      }
    });
    return { ok: true, difference };
  }
}
