import { Injectable } from "@nestjs/common";
import type { Tx } from "@one/domain/db";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { nextCode } from "@one/domain/codes";
import { notify, notifyUser, usersWithApp } from "@one/domain/notify";
import { canApp } from "@one/domain/access/permissions";
import { isTripFinished, sequenceStops } from "@one/domain/delivery/trip";
import { failSchema, MAX_PROOF, PROOF_MIME, tripSchema } from "@one/domain/delivery/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

const ACTIVE = { in: ["PLANNED", "IN_PROGRESS"] as ("PLANNED" | "IN_PROGRESS")[] };


export type ProofFile = { mimetype: string; size: number; buffer: Buffer };

/** ຖ້ຽວສົ່ງເຄື່ອງ: ຈັດຖ້ຽວ, ເລີ່ມ, ສົ່ງແລ້ວ/ສົ່ງບໍ່ໄດ້, ຍົກເລີກ (ຍ້າຍມາຈາກ server actions ຂອງ web ແບບ 1:1) */
@Injectable()
export class TripsService {
  constructor(private readonly prisma: PrismaService) {}

  /** ຈັດຖ້ຽວ: ລົດ + ຄົນຂັບ + ບິນທີ່ລໍຖ້າສົ່ງ (ລຳດັບຕາມທີ່ເລືອກ) → ແຈ້ງເຕືອນຄົນຂັບ */
  async create(user: ApiUser, input: unknown): Promise<ActionResult & { code?: string }> {
    const parsed = tripSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ກະລຸນາເລືອກລົດ, ຄົນຂັບ ແລະບິນ" };
    const { vehicleId, driverId, date, saleIds, note } = parsed.data;
    const [vehicle, drivers] = await Promise.all([
      this.prisma.vehicle.findUnique({ where: { id: vehicleId } }),
      usersWithApp(this.prisma, "delivery", "EDIT"),
    ]);
    if (!vehicle || !vehicle.isActive) return { ok: false, error: "ລົດນີ້ໃຊ້ງານບໍ່ໄດ້" };
    if (!drivers.includes(driverId)) return { ok: false, error: "ຄົນຂັບຕ້ອງມີສິດແກ້ໄຂໃນແອັບຂົນສົ່ງ" };
    let code = "";
    try {
      await this.prisma.$transaction(async (tx) => {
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
            createdById: user.id,
            stops: { create: stops },
          },
        });
        await notifyUser(tx, { userId: driverId, app: "delivery", type: "trip.assigned", subject: code, link: "/delivery/driver" });
        await audit(tx, { userId: user.id, action: "trip.create", refType: "trip", refId: trip.id, detail: { code, vehicle: vehicle.plate, stops: stops.length } });
      });
    } catch (e) {
      return { ok: false, error: e instanceof Error && e.message === "STALE" ? "ບາງບິນຖືກຈັດຖ້ຽວ ຫຼືສົ່ງແລ້ວ — ໂຫຼດໜ້າໃໝ່" : "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true, code };
  }

  /** ກວດວ່າເປັນຄົນຂັບຂອງຖ້ຽວ ຫຼື ມີສິດ MANAGE */
  private async loadTripForActor(user: ApiUser, tripId: string) {
    const trip = await this.prisma.deliveryTrip.findUnique({ where: { id: tripId } });
    if (!trip) return { trip: null, error: "ບໍ່ພົບຖ້ຽວ" };
    if (trip.driverId !== user.id && !canApp(user.access, "delivery", "MANAGE")) {
      return { trip: null, error: "ສະເພາະຄົນຂັບຂອງຖ້ຽວນີ້" };
    }
    return { trip, error: null };
  }

  async start(user: ApiUser, tripId: string): Promise<ActionResult> {
    const { trip, error } = await this.loadTripForActor(user, tripId);
    if (!trip) return { ok: false, error: error! };
    if (trip.status !== "PLANNED") return { ok: false, error: "ຖ້ຽວນີ້ອອກເດີນທາງແລ້ວ ຫຼືຈົບແລ້ວ" };
    await this.prisma.$transaction(async (tx) => {
      await tx.deliveryTrip.update({ where: { id: trip.id }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
      await audit(tx, { userId: user.id, action: "trip.start", refType: "trip", refId: trip.id, detail: { code: trip.code } });
    });
    return { ok: true };
  }

  /** ຫຼັງປ່ຽນສະຖານະຈຸດສົ່ງ: ຖ້າບໍ່ມີຈຸດລໍຖ້າ → ຖ້ຽວຈົບ + ແຈ້ງເຕືອນຜູ້ຈັດການ */
  private async finishIfDone(tx: Tx, tripId: string, code: string) {
    const stops = await tx.deliveryStop.findMany({ where: { tripId }, select: { status: true } });
    if (!isTripFinished(stops)) return;
    await tx.deliveryTrip.update({ where: { id: tripId }, data: { status: "DONE", finishedAt: new Date() } });
    await notify(tx, { app: "delivery", level: "MANAGE", type: "trip.done", subject: code, link: "/delivery/trips" });
  }

  /** ສົ່ງແລ້ວ (+ ຮູບຫຼັກຖານ) — ບິນ → DELIVERED */
  async deliver(user: ApiUser, stopId: string, receiverNameRaw: unknown, photo?: ProofFile): Promise<ActionResult> {
    const receiverName = String(receiverNameRaw ?? "").trim().slice(0, 100);
    const stop = await this.prisma.deliveryStop.findUnique({ where: { id: stopId }, include: { sale: { select: { code: true } } } });
    if (!stop) return { ok: false, error: "ບໍ່ພົບຈຸດສົ່ງ" };
    const { trip, error } = await this.loadTripForActor(user, stop.tripId);
    if (!trip) return { ok: false, error: error! };
    if (trip.status === "DONE" || trip.status === "CANCELLED") return { ok: false, error: "ຖ້ຽວນີ້ຈົບແລ້ວ" };
    if (stop.status !== "PENDING") return { ok: false, error: "ຈຸດນີ້ບັນທຶກແລ້ວ" };
    let proof: { mimeType: string; size: number; data: Uint8Array<ArrayBuffer> } | null = null;
    if (photo && photo.size > 0) {
      if (!PROOF_MIME.includes(photo.mimetype)) return { ok: false, error: "ຮັບສະເພາະຮູບ JPG/PNG/WebP" };
      if (photo.size > MAX_PROOF) return { ok: false, error: "ຮູບໃຫຍ່ເກີນ 2MB" };
      proof = { mimeType: photo.mimetype, size: photo.size, data: new Uint8Array(photo.buffer) };
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (trip.status === "PLANNED") await tx.deliveryTrip.update({ where: { id: trip.id }, data: { status: "IN_PROGRESS", startedAt: now } });
      await tx.deliveryStop.update({ where: { id: stop.id }, data: { status: "DELIVERED", receiverName: receiverName || null, doneAt: now } });
      if (proof) await tx.deliveryProof.create({ data: { stopId: stop.id, ...proof } });
      await tx.sale.update({ where: { id: stop.saleId }, data: { deliveryStatus: "DELIVERED", deliveredAt: now } });
      await audit(tx, { userId: user.id, action: "trip.deliver", refType: "sale", refId: stop.saleId, detail: { trip: trip.code, sale: stop.sale.code, receiverName, photo: !!proof } });
      await this.finishIfDone(tx, trip.id, trip.code);
    });
    return { ok: true };
  }

  /** ສົ່ງບໍ່ສຳເລັດ → ບິນກັບໄປລໍຖ້າຈັດສົ່ງ (ຈັດຖ້ຽວໃໝ່ໄດ້) */
  async fail(user: ApiUser, stopId: string, input: unknown): Promise<ActionResult> {
    const parsed = failSchema.safeParse(input);
    if (!parsed.success || !stopId) return { ok: false, error: "ກະລຸນາໃສ່ເຫດຜົນ" };
    const stop = await this.prisma.deliveryStop.findUnique({ where: { id: stopId }, include: { sale: { select: { code: true } } } });
    if (!stop) return { ok: false, error: "ບໍ່ພົບຈຸດສົ່ງ" };
    const { trip, error } = await this.loadTripForActor(user, stop.tripId);
    if (!trip) return { ok: false, error: error! };
    if (trip.status === "DONE" || trip.status === "CANCELLED") return { ok: false, error: "ຖ້ຽວນີ້ຈົບແລ້ວ" };
    if (stop.status !== "PENDING") return { ok: false, error: "ຈຸດນີ້ບັນທຶກແລ້ວ" };
    await this.prisma.$transaction(async (tx) => {
      if (trip.status === "PLANNED") await tx.deliveryTrip.update({ where: { id: trip.id }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
      await tx.deliveryStop.update({ where: { id: stop.id }, data: { status: "FAILED", note: parsed.data.reason, doneAt: new Date() } });
      await notify(tx, { app: "delivery", level: "MANAGE", type: "stop.failed", subject: stop.sale.code, link: "/delivery" });
      await audit(tx, { userId: user.id, action: "trip.fail", refType: "sale", refId: stop.saleId, detail: { trip: trip.code, reason: parsed.data.reason } });
      await this.finishIfDone(tx, trip.id, trip.code);
    });
    return { ok: true };
  }

  /** ຍົກເລີກຖ້ຽວ (MANAGE): ຈຸດທີ່ຍັງລໍຖ້າ → FAILED, ບິນກັບໄປລໍຖ້າຈັດສົ່ງ */
  async cancel(user: ApiUser, tripId: string): Promise<ActionResult> {
    const trip = await this.prisma.deliveryTrip.findUnique({ where: { id: tripId } });
    if (!trip || trip.status === "DONE" || trip.status === "CANCELLED") return { ok: false, error: "ຍົກເລີກຖ້ຽວນີ້ບໍ່ໄດ້" };
    await this.prisma.$transaction(async (tx) => {
      await tx.deliveryStop.updateMany({ where: { tripId, status: "PENDING" }, data: { status: "FAILED", note: "ຍົກເລີກຖ້ຽວ", doneAt: new Date() } });
      await tx.deliveryTrip.update({ where: { id: tripId }, data: { status: "CANCELLED", finishedAt: new Date() } });
      await audit(tx, { userId: user.id, action: "trip.cancel", refType: "trip", refId: tripId, detail: { code: trip.code } });
    });
    return { ok: true };
  }
}
