"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { ACC, AccountingError, expenseLines, postJournal, reverseRef } from "@/modules/accounting/server";

function revalidate() {
  revalidatePath("/delivery", "layout");
  revalidatePath("/accounting", "layout");
}

const vehicleSchema = z.object({
  id: z.string().optional(),
  plate: z.string().trim().min(1).max(30),
  name: z.string().trim().min(1).max(100),
  capacityKg: z.union([z.coerce.number().min(0), z.literal("")]).optional(),
  isActive: z.boolean().default(true),
  note: z.string().trim().max(300).optional(),
});

export async function saveVehicle(input: z.input<typeof vehicleSchema>): Promise<ActionResult> {
  const session = await requireApp("delivery", "MANAGE");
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
    const v = id ? await prisma.vehicle.update({ where: { id }, data }) : await prisma.vehicle.create({ data });
    await audit(prisma, { userId: session.user.id, action: id ? "vehicle.update" : "vehicle.create", refType: "vehicle", refId: v.id, detail: { plate, name } });
  } catch {
    return { ok: false, error: "ທະບຽນລົດນີ້ມີຢູ່ແລ້ວ" };
  }
  revalidate();
  return { ok: true };
}

const costSchema = z.object({
  vehicleId: z.string().min(1),
  tripId: z.string().optional(),
  date: z.string().min(1),
  type: z.enum(["FUEL", "REPAIR", "OTHER"]),
  amount: z.coerce.number().positive().max(1e13),
  method: z.enum(["CASH", "TRANSFER"]),
  note: z.string().trim().max(200).optional(),
});

const TYPE_LABEL = { FUEL: "ນ້ຳມັນ", REPAIR: "ສ້ອມແປງ", OTHER: "ອື່ນໆ" } as const;

/** ຄ່າໃຊ້ຈ່າຍລົດ → ລົງບັນຊີ Dr ຄ່າຂົນສົ່ງ / Cr ເງິນສົດ ຫຼື ທະນາຄານ */
export async function addVehicleCost(input: z.input<typeof costSchema>): Promise<ActionResult> {
  const session = await requireApp("delivery", "EDIT");
  const parsed = costSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { vehicleId, tripId, date, type, amount, method, note } = parsed.data;
  const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle) return { ok: false, error: "ບໍ່ພົບລົດ" };
  const when = new Date(date);
  const amt = Number(amount.toFixed(2));
  try {
    await prisma.$transaction(async (tx) => {
      const cost = await tx.vehicleCost.create({
        data: { vehicleId, tripId: tripId || null, date: when, type, amount: new Prisma.Decimal(amt), method, note: note || null, userId: session.user.id },
      });
      await postJournal(tx, {
        date: when,
        refType: "vehicleCost",
        refId: cost.id,
        memo: `ຄ່າ${TYPE_LABEL[type]}ລົດ ${vehicle.plate}${note ? ` — ${note}` : ""}`,
        userId: session.user.id,
        lines: expenseLines(ACC.EXP_TRANSPORT, method, amt),
      });
      await audit(tx, { userId: session.user.id, action: "vehicleCost.create", refType: "vehicle", refId: vehicleId, detail: { type, amount: amt } });
    });
  } catch (e) {
    return { ok: false, error: e instanceof AccountingError ? e.message : "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidate();
  return { ok: true };
}

/** ລຶບຄ່າໃຊ້ຈ່າຍລົດ (MANAGE) → ກັບລາຍການບັນຊີ */
export async function deleteVehicleCost(id: string): Promise<ActionResult> {
  const session = await requireApp("delivery", "MANAGE");
  const cost = await prisma.vehicleCost.findUnique({ where: { id } });
  if (!cost) return { ok: false, error: "ບໍ່ພົບລາຍການ" };
  try {
    await prisma.$transaction(async (tx) => {
      await reverseRef(tx, "vehicleCost", id, session.user.id, "ລຶບຄ່າໃຊ້ຈ່າຍລົດ (ກັບລາຍການ)");
      await tx.vehicleCost.delete({ where: { id } });
      await audit(tx, { userId: session.user.id, action: "vehicleCost.delete", refType: "vehicle", refId: cost.vehicleId, detail: { amount: Number(cost.amount) } });
    });
  } catch (e) {
    return { ok: false, error: e instanceof AccountingError ? e.message : "ລຶບບໍ່ສຳເລັດ" };
  }
  revalidate();
  return { ok: true };
}
