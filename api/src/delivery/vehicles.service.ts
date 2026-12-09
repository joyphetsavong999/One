import { Injectable } from "@nestjs/common";
import { costSchema, vehicleSchema } from "@one/domain/delivery/schemas";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { ACC, AccountingError, expenseLines, postJournal, reverseRef } from "@one/domain/accounting/posting";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

const TYPE_LABEL = { FUEL: "ນ້ຳມັນ", REPAIR: "ສ້ອມແປງ", OTHER: "ອື່ນໆ" } as const;

/** ລົດ ແລະຄ່າໃຊ້ຈ່າຍລົດ (ລົງບັນຊີອັດຕະໂນມັດ) */
@Injectable()
export class VehiclesService {
  constructor(private readonly prisma: PrismaService) {}

  async save(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = vehicleSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ກະລຸນາໃສ່ທະບຽນ ແລະຊື່ລົດ" };
    const { id, plate, name, capacityKg, isActive, note } = parsed.data;
    const data = {
      plate,
      name,
      capacityKg: typeof capacityKg === "number" && capacityKg > 0 ? new Prisma.Decimal(capacityKg) : null,
      isActive,
      note: note || null,
    };
    try {
      const v = id ? await this.prisma.vehicle.update({ where: { id }, data }) : await this.prisma.vehicle.create({ data });
      await audit(this.prisma, { userId: user.id, action: id ? "vehicle.update" : "vehicle.create", refType: "vehicle", refId: v.id, detail: { plate, name } });
    } catch {
      return { ok: false, error: "ທະບຽນລົດນີ້ມີຢູ່ແລ້ວ" };
    }
    return { ok: true };
  }

  /** ຄ່າໃຊ້ຈ່າຍລົດ → ລົງບັນຊີ Dr ຄ່າຂົນສົ່ງ / Cr ເງິນສົດ ຫຼື ທະນາຄານ */
  async addCost(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = costSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { vehicleId, tripId, date, type, amount, method, note } = parsed.data;
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id: vehicleId } });
    if (!vehicle) return { ok: false, error: "ບໍ່ພົບລົດ" };
    const when = new Date(date);
    const amt = Number(amount.toFixed(2));
    try {
      await this.prisma.$transaction(async (tx) => {
        const cost = await tx.vehicleCost.create({
          data: { vehicleId, tripId: tripId || null, date: when, type, amount: new Prisma.Decimal(amt), method, note: note || null, userId: user.id },
        });
        await postJournal(tx, {
          date: when,
          refType: "vehicleCost",
          refId: cost.id,
          memo: `ຄ່າ${TYPE_LABEL[type]}ລົດ ${vehicle.plate}${note ? ` — ${note}` : ""}`,
          userId: user.id,
          lines: expenseLines(ACC.EXP_TRANSPORT, method, amt),
        });
        await audit(tx, { userId: user.id, action: "vehicleCost.create", refType: "vehicle", refId: vehicleId, detail: { type, amount: amt } });
      });
    } catch (e) {
      return { ok: false, error: e instanceof AccountingError ? e.message : "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }

  /** ລຶບຄ່າໃຊ້ຈ່າຍລົດ (MANAGE) → ກັບລາຍການບັນຊີ */
  async deleteCost(user: ApiUser, id: string): Promise<ActionResult> {
    const cost = await this.prisma.vehicleCost.findUnique({ where: { id } });
    if (!cost) return { ok: false, error: "ບໍ່ພົບລາຍການ" };
    try {
      await this.prisma.$transaction(async (tx) => {
        await reverseRef(tx, "vehicleCost", id, user.id, "ລຶບຄ່າໃຊ້ຈ່າຍລົດ (ກັບລາຍການ)");
        await tx.vehicleCost.delete({ where: { id } });
        await audit(tx, { userId: user.id, action: "vehicleCost.delete", refType: "vehicle", refId: cost.vehicleId, detail: { amount: Number(cost.amount) } });
      });
    } catch (e) {
      return { ok: false, error: e instanceof AccountingError ? e.message : "ລຶບບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }
}
