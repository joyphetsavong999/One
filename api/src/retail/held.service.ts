import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { canApp } from "@one/domain/access/permissions";
import { getOpenShift } from "@one/domain/retail/shift";
import {
  MAX_HELD_BILLS,
  heldPayloadSchema,
  holdBillSchema,
  type HoldResult,
  type ResumeResult,
} from "@one/domain/retail/held";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/**
 * ບິນທີ່ພັກໄວ້ໃນ POS. ພັກ / ເອີ້ນຄືນ ຕ້ອງມີກະເປີດ (ຄືກັບການຂາຍ).
 * ບໍ່ຈອງສະຕັອກ ແລະບໍ່ລົງບັນຊີ — ກວດທຸກຢ່າງຕອນຂາຍຈິງ
 */
@Injectable()
export class HeldService {
  constructor(private readonly prisma: PrismaService) {}

  async hold(user: ApiUser, input: unknown): Promise<HoldResult> {
    const parsed = holdBillSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບິນບໍ່ຖືກຕ້ອງ" };
    if (!(await getOpenShift(this.prisma, user.id))) return { ok: false, error: "ກະລຸນາເປີດກະກ່ອນ" };
    const { label, customerName, total, payload } = parsed.data;
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        if ((await tx.heldBill.count()) >= MAX_HELD_BILLS) throw new Error("FULL");
        const bill = await tx.heldBill.create({
          data: {
            userId: user.id,
            label: label || null,
            customerName: customerName || null,
            itemCount: payload.lines.length,
            total: new Prisma.Decimal(total.toFixed(2)),
            payload,
          },
        });
        await audit(tx, {
          userId: user.id,
          action: "held.create",
          refType: "heldBill",
          refId: bill.id,
          detail: { label: bill.label, customerName: bill.customerName, itemCount: bill.itemCount, total },
        });
        return bill.id;
      });
      return { ok: true, id };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error && e.message === "FULL" ? `ພັກບິນໄດ້ສູງສຸດ ${MAX_HELD_BILLS} ບິນ` : "ພັກບິນບໍ່ສຳເລັດ",
      };
    }
  }

  /** ເອີ້ນຄືນ = ອ່ານກະຕ່າ ແລ້ວລຶບບິນທີ່ພັກ ໃນ transaction ດຽວ. 2 ເຄື່ອງກົດພ້ອມກັນ → ໄດ້ເຄື່ອງດຽວ */
  async resume(user: ApiUser, id: string): Promise<ResumeResult> {
    if (!(await getOpenShift(this.prisma, user.id))) return { ok: false, error: "ກະລຸນາເປີດກະກ່ອນ" };
    try {
      const payload = await this.prisma.$transaction(async (tx) => {
        const bill = await tx.heldBill.findUnique({ where: { id } });
        if (!bill) throw new Error("GONE");
        // deleteMany ບໍ່ throw — ກວດຈຳນວນເອງ: 0 = ອີກເຄື່ອງເອີ້ນຄືນໄປກ່ອນແລ້ວ
        const { count } = await tx.heldBill.deleteMany({ where: { id } });
        if (count !== 1) throw new Error("GONE");
        await audit(tx, {
          userId: user.id,
          action: "held.resume",
          refType: "heldBill",
          refId: id,
          detail: { label: bill.label, customerName: bill.customerName, heldBy: bill.userId, total: Number(bill.total) },
        });
        return bill.payload;
      });
      const parsed = heldPayloadSchema.safeParse(payload);
      // ຂໍ້ມູນໃນ DB ຜ່ານການກວດຕອນພັກແລ້ວ — ຖ້າອ່ານບໍ່ໄດ້ ແມ່ນມີຄົນແກ້ DB ໂດຍກົງ
      if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບິນທີ່ພັກເສຍຫາຍ" };
      return { ok: true, payload: parsed.data };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error && e.message === "GONE" ? "ບິນນີ້ຖືກເອີ້ນຄືນ ຫຼືລຶບແລ້ວ" : "ເອີ້ນຄືນບໍ່ສຳເລັດ",
      };
    }
  }

  /** ລຶບບິນທີ່ພັກ: ຄົນທີ່ພັກ ຫຼືຜູ້ທີ່ມີສິດ MANAGE */
  async discard(user: ApiUser, id: string): Promise<ActionResult> {
    const bill = await this.prisma.heldBill.findUnique({ where: { id } });
    if (!bill) return { ok: false, error: "ບິນນີ້ຖືກເອີ້ນຄືນ ຫຼືລຶບແລ້ວ" };
    if (bill.userId !== user.id && !canApp(user.access, "retail", "MANAGE")) {
      return { ok: false, error: "ລຶບໄດ້ສະເພາະບິນທີ່ຕົນເອງພັກ" };
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.heldBill.deleteMany({ where: { id } });
        if (count !== 1) throw new Error("GONE");
        await audit(tx, {
          userId: user.id,
          action: "held.discard",
          refType: "heldBill",
          refId: id,
          detail: { label: bill.label, customerName: bill.customerName, heldBy: bill.userId, total: Number(bill.total) },
        });
      });
    } catch {
      return { ok: false, error: "ບິນນີ້ຖືກເອີ້ນຄືນ ຫຼືລຶບແລ້ວ" };
    }
    return { ok: true };
  }
}
