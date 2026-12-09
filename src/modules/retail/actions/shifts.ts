"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { notify } from "@/core/notify";
import { cashDiffLines, postJournal } from "@/modules/accounting/server";
import { nextCode } from "@/core/codes";
import { canApp } from "@/core/access/permissions";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { computeShiftSummary, getOpenShift } from "@/modules/retail/server";
import { shiftDifference } from "@/modules/retail/lib/shift";

const money = z.coerce.number().min(0).max(1e13);

/** ເປີດກະ: ໃສ່ເງິນທອນຕັ້ງຕົ້ນໃນລິ້ນຊັກ. 1 ຄົນເປີດໄດ້ 1 ກະເທື່ອລະກະ */
export async function openShift(input: { openingCash: number | string }): Promise<ActionResult> {
  const session = await requireApp("retail", "EDIT");
  const parsed = z.object({ openingCash: money }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຈຳນວນເງິນບໍ່ຖືກຕ້ອງ" };
  try {
    await prisma.$transaction(async (tx) => {
      if (await getOpenShift(tx, session.user.id)) throw new Error("ALREADY_OPEN");
      const shift = await tx.cashShift.create({
        data: {
          code: await nextCode(tx, "SH"),
          userId: session.user.id,
          openingCash: new Prisma.Decimal(parsed.data.openingCash.toFixed(2)),
        },
      });
      await audit(tx, {
        userId: session.user.id,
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
  revalidatePath("/retail", "layout");
  return { ok: true };
}

/**
 * ປິດກະ: ນັບເງິນຈິງໃນລິ້ນຊັກ (LAK, ເງິນຕ່າງປະເທດແປງເປັນກີບ) ທຽບກັບທີ່ລະບົບຄິດ.
 * ປິດກະຂອງຕົນເອງ ຫຼື ຜູ້ທີ່ມີສິດ MANAGE ໃນແອັບຂາຍໜ້າຮ້ານ ປິດແທນໄດ້. ເງິນຂາດ/ເກີນ → ແຈ້ງເຕືອນຜູ້ຈັດການ
 */
export async function closeShift(input: {
  shiftId: string;
  closingCash: number | string;
  note?: string;
}): Promise<ActionResult & { difference?: number }> {
  const session = await requireApp("retail", "EDIT");
  const parsed = z
    .object({ shiftId: z.string().min(1), closingCash: money, note: z.string().trim().max(300).optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  const { shiftId, closingCash, note } = parsed.data;

  const shift = await prisma.cashShift.findUnique({ where: { id: shiftId } });
  if (!shift || shift.status !== "OPEN") return { ok: false, error: "ກະນີ້ປິດແລ້ວ ຫຼືບໍ່ພົບ" };
  if (shift.userId !== session.user.id && !canApp(session.user.access, "retail", "MANAGE")) {
    return { ok: false, error: "ປິດໄດ້ສະເພາະກະຂອງຕົນເອງ" };
  }

  const closedAt = new Date();
  let difference = 0;
  await prisma.$transaction(async (tx) => {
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
      userId: session.user.id,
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
        userId: session.user.id,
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
  revalidatePath("/retail", "layout");
  return { ok: true, difference };
}
