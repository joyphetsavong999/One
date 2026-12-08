"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { nextCode } from "@/core/codes";
import { notify, notifyUser, usersWithApp } from "@/core/notify";
import { canApp } from "@/core/access/permissions";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { isTripFinished, sequenceStops } from "@/modules/delivery/lib/trip";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

function revalidate() {
  revalidatePath("/delivery", "layout");
  revalidatePath("/retail/sales");
  revalidatePath("/warehouse/picking");
}

const ACTIVE = { in: ["PLANNED", "IN_PROGRESS"] as ("PLANNED" | "IN_PROGRESS")[] };

const tripSchema = z.object({
  vehicleId: z.string().min(1),
  driverId: z.string().min(1),
  date: z.string().min(1),
  saleIds: z.array(z.string().min(1)).min(1).max(50),
  note: z.string().trim().max(300).optional(),
});

/** ຈັດຖ້ຽວ: ລົດ + ຄົນຂັບ + ບິນທີ່ລໍຖ້າສົ່ງ (ລຳດັບຕາມທີ່ເລືອກ) → ແຈ້ງເຕືອນຄົນຂັບ */
export async function createTrip(input: z.input<typeof tripSchema>): Promise<ActionResult & { code?: string }> {
  const session = await requireApp("delivery", "EDIT");
  const parsed = tripSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ກະລຸນາເລືອກລົດ, ຄົນຂັບ ແລະບິນ" };
  const { vehicleId, driverId, date, saleIds, note } = parsed.data;
  const [vehicle, drivers] = await Promise.all([
    prisma.vehicle.findUnique({ where: { id: vehicleId } }),
    usersWithApp(prisma, "delivery", "EDIT"),
  ]);
  if (!vehicle || !vehicle.isActive) return { ok: false, error: "ລົດນີ້ໃຊ້ງານບໍ່ໄດ້" };
  if (!drivers.includes(driverId)) return { ok: false, error: "ຄົນຂັບຕ້ອງມີສິດແກ້ໄຂໃນແອັບຂົນສົ່ງ" };
  let code = "";
  try {
    await prisma.$transaction(async (tx) => {
      const stops = sequenceStops(saleIds);
      const sales = await tx.sale.findMany({
        where: {
          id: { in: stops.map((s) => s.saleId) },
          status: "COMPLETED",
          deliveryStatus: "PENDING",
          deliveryStops: { none: { status: "PENDING", trip: { status: ACTIVE } } },
        },
        select: { id: true },
      });
      if (sales.length !== stops.length) throw new Error("STALE");
      code = await nextCode(tx, "DLV");
      const trip = await tx.deliveryTrip.create({
        data: {
          code,
          vehicleId,
          driverId,
          date: new Date(date),
          note: note || null,
          createdById: session.user.id,
          stops: { create: stops },
        },
      });
      await notifyUser(tx, { userId: driverId, app: "delivery", type: "trip.assigned", subject: code, link: "/delivery/driver" });
      await audit(tx, { userId: session.user.id, action: "trip.create", refType: "trip", refId: trip.id, detail: { code, vehicle: vehicle.plate, stops: stops.length } });
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.message === "STALE" ? "ບາງບິນຖືກຈັດຖ້ຽວ ຫຼືສົ່ງແລ້ວ — ໂຫຼດໜ້າໃໝ່" : "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidate();
  return { ok: true, code };
}

/** ກວດວ່າເປັນຄົນຂັບຂອງຖ້ຽວ ຫຼື ມີສິດ MANAGE */
async function loadTripForActor(tripId: string) {
  const session = await requireApp("delivery", "EDIT");
  const trip = await prisma.deliveryTrip.findUnique({ where: { id: tripId } });
  if (!trip) return { session, trip: null, error: "ບໍ່ພົບຖ້ຽວ" };
  if (trip.driverId !== session.user.id && !canApp(session.user.access, "delivery", "MANAGE")) {
    return { session, trip: null, error: "ສະເພາະຄົນຂັບຂອງຖ້ຽວນີ້" };
  }
  return { session, trip, error: null };
}

export async function startTrip(tripId: string): Promise<ActionResult> {
  const { session, trip, error } = await loadTripForActor(tripId);
  if (!trip) return { ok: false, error: error! };
  if (trip.status !== "PLANNED") return { ok: false, error: "ຖ້ຽວນີ້ອອກເດີນທາງແລ້ວ ຫຼືຈົບແລ້ວ" };
  await prisma.$transaction(async (tx) => {
    await tx.deliveryTrip.update({ where: { id: trip.id }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
    await audit(tx, { userId: session.user.id, action: "trip.start", refType: "trip", refId: trip.id, detail: { code: trip.code } });
  });
  revalidate();
  return { ok: true };
}

/** ຫຼັງປ່ຽນສະຖານະຈຸດສົ່ງ: ຖ້າບໍ່ມີຈຸດລໍຖ້າ → ຖ້ຽວຈົບ + ແຈ້ງເຕືອນຜູ້ຈັດການ */
async function finishIfDone(tx: Tx, tripId: string, code: string) {
  const stops = await tx.deliveryStop.findMany({ where: { tripId }, select: { status: true } });
  if (!isTripFinished(stops)) return;
  await tx.deliveryTrip.update({ where: { id: tripId }, data: { status: "DONE", finishedAt: new Date() } });
  await notify(tx, { app: "delivery", level: "MANAGE", type: "trip.done", subject: code, link: "/delivery/trips" });
}

const PROOF_MIME = ["image/jpeg", "image/png", "image/webp"];
const MAX_PROOF = 2 * 1024 * 1024;

/** ສົ່ງແລ້ວ (FormData: stopId, receiverName, photo?) — ບິນ → DELIVERED */
export async function deliverStop(formData: FormData): Promise<ActionResult> {
  const stopId = String(formData.get("stopId") ?? "");
  const receiverName = String(formData.get("receiverName") ?? "").trim().slice(0, 100);
  const photo = formData.get("photo");
  const stop = await prisma.deliveryStop.findUnique({ where: { id: stopId }, include: { sale: { select: { code: true } } } });
  if (!stop) return { ok: false, error: "ບໍ່ພົບຈຸດສົ່ງ" };
  const { session, trip, error } = await loadTripForActor(stop.tripId);
  if (!trip) return { ok: false, error: error! };
  if (trip.status === "DONE" || trip.status === "CANCELLED") return { ok: false, error: "ຖ້ຽວນີ້ຈົບແລ້ວ" };
  if (stop.status !== "PENDING") return { ok: false, error: "ຈຸດນີ້ບັນທຶກແລ້ວ" };
  let proof: { mimeType: string; size: number; data: Uint8Array<ArrayBuffer> } | null = null;
  if (photo instanceof File && photo.size > 0) {
    if (!PROOF_MIME.includes(photo.type)) return { ok: false, error: "ຮັບສະເພາະຮູບ JPG/PNG/WebP" };
    if (photo.size > MAX_PROOF) return { ok: false, error: "ຮູບໃຫຍ່ເກີນ 2MB" };
    proof = { mimeType: photo.type, size: photo.size, data: new Uint8Array(await photo.arrayBuffer()) };
  }
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    if (trip.status === "PLANNED") await tx.deliveryTrip.update({ where: { id: trip.id }, data: { status: "IN_PROGRESS", startedAt: now } });
    await tx.deliveryStop.update({ where: { id: stop.id }, data: { status: "DELIVERED", receiverName: receiverName || null, doneAt: now } });
    if (proof) await tx.deliveryProof.create({ data: { stopId: stop.id, ...proof } });
    await tx.sale.update({ where: { id: stop.saleId }, data: { deliveryStatus: "DELIVERED", deliveredAt: now } });
    await audit(tx, { userId: session.user.id, action: "trip.deliver", refType: "sale", refId: stop.saleId, detail: { trip: trip.code, sale: stop.sale.code, receiverName, photo: !!proof } });
    await finishIfDone(tx, trip.id, trip.code);
  });
  revalidate();
  return { ok: true };
}

/** ສົ່ງບໍ່ສຳເລັດ → ບິນກັບໄປລໍຖ້າຈັດສົ່ງ (ຈັດຖ້ຽວໃໝ່ໄດ້) */
export async function failStop(input: { stopId: string; reason: string }): Promise<ActionResult> {
  const parsed = z.object({ stopId: z.string().min(1), reason: z.string().trim().min(1).max(300) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "ກະລຸນາໃສ່ເຫດຜົນ" };
  const stop = await prisma.deliveryStop.findUnique({ where: { id: parsed.data.stopId }, include: { sale: { select: { code: true } } } });
  if (!stop) return { ok: false, error: "ບໍ່ພົບຈຸດສົ່ງ" };
  const { session, trip, error } = await loadTripForActor(stop.tripId);
  if (!trip) return { ok: false, error: error! };
  if (trip.status === "DONE" || trip.status === "CANCELLED") return { ok: false, error: "ຖ້ຽວນີ້ຈົບແລ້ວ" };
  if (stop.status !== "PENDING") return { ok: false, error: "ຈຸດນີ້ບັນທຶກແລ້ວ" };
  await prisma.$transaction(async (tx) => {
    if (trip.status === "PLANNED") await tx.deliveryTrip.update({ where: { id: trip.id }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
    await tx.deliveryStop.update({ where: { id: stop.id }, data: { status: "FAILED", note: parsed.data.reason, doneAt: new Date() } });
    await notify(tx, { app: "delivery", level: "MANAGE", type: "stop.failed", subject: stop.sale.code, link: "/delivery" });
    await audit(tx, { userId: session.user.id, action: "trip.fail", refType: "sale", refId: stop.saleId, detail: { trip: trip.code, reason: parsed.data.reason } });
    await finishIfDone(tx, trip.id, trip.code);
  });
  revalidate();
  return { ok: true };
}

/** ຍົກເລີກຖ້ຽວ (MANAGE): ຈຸດທີ່ຍັງລໍຖ້າ → FAILED, ບິນກັບໄປລໍຖ້າຈັດສົ່ງ */
export async function cancelTrip(tripId: string): Promise<ActionResult> {
  const session = await requireApp("delivery", "MANAGE");
  const trip = await prisma.deliveryTrip.findUnique({ where: { id: tripId } });
  if (!trip || trip.status === "DONE" || trip.status === "CANCELLED") return { ok: false, error: "ຍົກເລີກຖ້ຽວນີ້ບໍ່ໄດ້" };
  await prisma.$transaction(async (tx) => {
    await tx.deliveryStop.updateMany({ where: { tripId, status: "PENDING" }, data: { status: "FAILED", note: "ຍົກເລີກຖ້ຽວ", doneAt: new Date() } });
    await tx.deliveryTrip.update({ where: { id: tripId }, data: { status: "CANCELLED", finishedAt: new Date() } });
    await audit(tx, { userId: session.user.id, action: "trip.cancel", refType: "trip", refId: tripId, detail: { code: trip.code } });
  });
  revalidate();
  return { ok: true };
}
