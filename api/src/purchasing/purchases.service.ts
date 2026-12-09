import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { notify } from "@one/domain/notify";
import { AccountingError, postJournal } from "@one/domain/accounting/posting";
import { receiptLines } from "@one/domain/accounting/journal";
import { receiveStock } from "@one/domain/warehouse/stock";
import { buildPurchaseRows, createPurchaseOrder } from "@one/domain/purchasing/orders";
import { poStatusAfterReceipt, remainingToReceive } from "@one/domain/purchasing/po";
import { ATTACH_MAX_BYTES, ATTACH_MIME, purchaseSchema, receiveSchema } from "@one/domain/purchasing/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

export type AttachmentFile = { originalname: string; mimetype: string; size: number; buffer: Buffer };

function parseDate(v?: string): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** ໃບສັ່ງຊື້ (PO): ສ້າງ → ອະນຸມັດ → ຮັບເຄື່ອງ (ເປັນງວດໄດ້) / ຍົກເລີກ + ແນບໃບບິນ */
@Injectable()
export class PurchasesService {
  constructor(private readonly prisma: PrismaService) {}

  /** ສ້າງໃບສັ່ງຊື້ → "ລໍຖ້າອະນຸມັດ" (ທຸກ PO ຕ້ອງອະນຸມັດກ່ອນສົ່ງໃຫ້ຜູ້ສະໜອງ) */
  async create(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = purchaseSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { supplierId, supplierInvoiceNo, note, expectedAt, items } = parsed.data;
    const built = await buildPurchaseRows(this.prisma, items);
    if (!built.ok) return built;
    try {
      await this.prisma.$transaction(async (tx) => {
        const po = await createPurchaseOrder(tx, {
          userId: user.id,
          supplierId,
          rows: built.rows,
          supplierInvoiceNo,
          note,
          expectedAt: parseDate(expectedAt),
        });
        await audit(tx, { userId: user.id, action: "purchase.create", refType: "purchase", refId: po.id, detail: { code: po.code } });
      });
    } catch {
      return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }

  /** ອະນຸມັດ PO (MANAGE) → "ສັ່ງແລ້ວ" ລໍຖ້າຮັບເຄື່ອງ + ແຈ້ງເຕືອນສາງ */
  async approve(user: ApiUser, id: string): Promise<ActionResult> {
    const po = await this.prisma.purchase.findUnique({ where: { id } });
    if (!po) return { ok: false, error: "ບໍ່ພົບໃບສັ່ງຊື້" };
    if (po.status !== "PENDING_APPROVAL" && po.status !== "DRAFT") return { ok: false, error: "ໃບນີ້ບໍ່ໄດ້ລໍຖ້າອະນຸມັດ" };
    await this.prisma.$transaction(async (tx) => {
      await tx.purchase.update({ where: { id }, data: { status: "ORDERED", approvedById: user.id, approvedAt: new Date() } });
      await audit(tx, { userId: user.id, action: "purchase.approve", refType: "purchase", refId: id, detail: { code: po.code } });
      await notify(tx, { app: "warehouse", level: "EDIT", type: "po.toReceive", subject: po.code, link: "/warehouse/receiving" });
    });
    return { ok: true };
  }

  /**
   * ຮັບເຄື່ອງເຂົ້າສະຕັອກຕາມ PO (ຮັບເປັນງວດໄດ້). ສະຕັອກ + ຕົ້ນທຶນສະເລ່ຍ + ບັນຊີ + ລາຄາຜູ້ສະໜອງ
   * ຢູ່ໃນ transaction ດຽວກັນ — ລົ້ມຂັ້ນໃດ = ຍົກເລີກທັງໝົດ
   */
  async receive(user: ApiUser, purchaseId: string, input: unknown): Promise<ActionResult> {
    const parsed = receiveSchema.safeParse(input);
    if (!parsed.success || !purchaseId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { lines, supplierInvoiceNo } = parsed.data;
    try {
      await this.prisma.$transaction(
        async (tx) => {
          const po = await tx.purchase.findUniqueOrThrow({ where: { id: purchaseId }, include: { items: true } });
          if (po.status !== "ORDERED" && po.status !== "PARTIAL") throw new Error("NOT_ORDERED");
          let any = false;
          let receivedCost = 0;
          for (const l of lines) {
            if (l.qty <= 0) continue;
            const item = po.items.find((i) => i.id === l.itemId);
            if (!item) throw new Error("NOT_FOUND");
            if (l.qty > remainingToReceive(item) + 1e-9) throw new Error("OVER");
            const perUnitBase = Number(item.qtyBase) / Number(item.qty); // ອັດຕາແປງຂອງຫົວໜ່ວຍທີ່ຊື້
            const qtyBase = new Prisma.Decimal((l.qty * perUnitBase).toFixed(4));
            const totalCost = new Prisma.Decimal((l.qty * Number(item.unitCost)).toFixed(2));
            await receiveStock(tx, { productId: item.productId, userId: user.id, qtyBase, totalCost, purchaseId });
            receivedCost += Number(totalCost);
            await tx.purchaseItem.update({ where: { id: item.id }, data: { qtyReceived: { increment: new Prisma.Decimal(l.qty.toFixed(4)) } } });
            await tx.supplierPrice.create({
              data: {
                supplierId: po.supplierId,
                productId: item.productId,
                unitCost: new Prisma.Decimal((Number(item.unitCost) / perUnitBase).toFixed(2)),
                purchaseId,
              },
            });
            any = true;
          }
          if (!any) throw new Error("EMPTY");
          // ລົງບັນຊີ: Dr ສິນຄ້າຄົງເຫຼືອ / Cr ເຈົ້າໜີ້
          await postJournal(tx, { refType: "purchase", refId: purchaseId, memo: `ຮັບເຄື່ອງ ${po.code}`, userId: user.id, lines: receiptLines(receivedCost) });
          const items = await tx.purchaseItem.findMany({ where: { purchaseId } });
          const status = poStatusAfterReceipt(items);
          await tx.purchase.update({
            where: { id: purchaseId },
            data: { status, ...(status === "RECEIVED" ? { receivedAt: new Date() } : {}), ...(supplierInvoiceNo ? { supplierInvoiceNo } : {}) },
          });
          await audit(tx, { userId: user.id, action: "purchase.receive", refType: "purchase", refId: purchaseId, detail: { code: po.code, status, lines } });
        },
        { timeout: 60_000, maxWait: 10_000 }
      );
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      return {
        ok: false,
        error:
          m === "NOT_ORDERED"
            ? "ໃບນີ້ຍັງບໍ່ໄດ້ອະນຸມັດ ຫຼືຮັບຄົບແລ້ວ"
            : m === "OVER"
              ? "ຈຳນວນເກີນທີ່ຍັງເຫຼືອໃນ PO"
              : m === "EMPTY"
                ? "ກະລຸນາໃສ່ຈຳນວນຢ່າງໜ້ອຍ 1 ລາຍການ"
                : e instanceof AccountingError
                  ? e.message
                  : "ຮັບເຂົ້າສະຕັອກບໍ່ສຳເລັດ",
      };
    }
    return { ok: true };
  }

  /** ຍົກເລີກ (MANAGE) — ສະເພາະໃບທີ່ຍັງບໍ່ໄດ້ຮັບເຄື່ອງ */
  async cancel(user: ApiUser, id: string): Promise<ActionResult> {
    const purchase = await this.prisma.purchase.findUnique({ where: { id } });
    if (!purchase) return { ok: false, error: "ບໍ່ພົບໃບຮັບ" };
    // ຮັບເຂົ້າແລ້ວ (ບາງສ່ວນ ຫຼືຄົບ) ຕ້ອງໃຊ້ການປັບປຸງສະຕັອກແກ້ໄຂແທນ
    if (!["DRAFT", "PENDING_APPROVAL", "ORDERED"].includes(purchase.status)) return { ok: false, error: "ຍົກເລີກໄດ້ສະເພາະໃບທີ່ຍັງບໍ່ໄດ້ຮັບເຄື່ອງ" };
    await this.prisma.$transaction(async (tx) => {
      await tx.purchase.update({ where: { id }, data: { status: "CANCELLED" } });
      await audit(tx, { userId: user.id, action: "purchase.cancel", refType: "purchase", refId: id, detail: { code: purchase.code } });
    });
    return { ok: true };
  }

  /** ແນບໃບບິນຜູ້ສະໜອງ (ຮູບ/PDF) — ເກັບໃນ DB ຕິດ backup ອັດຕະໂນມັດ */
  async addAttachment(purchaseId: string, file?: AttachmentFile): Promise<ActionResult> {
    if (!purchaseId || !file || file.size === 0) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    if (!ATTACH_MIME.includes(file.mimetype)) return { ok: false, error: "ຮັບສະເພາະຮູບ (JPG/PNG/WebP) ຫຼື PDF" };
    if (file.size > ATTACH_MAX_BYTES) return { ok: false, error: "ໄຟລ໌ໃຫຍ່ເກີນ 2MB" };
    const purchase = await this.prisma.purchase.findUnique({ where: { id: purchaseId }, select: { id: true } });
    if (!purchase) return { ok: false, error: "ບໍ່ພົບໃບຮັບ" };
    await this.prisma.purchaseAttachment.create({
      data: { purchaseId, filename: file.originalname || "attachment", mimeType: file.mimetype, size: file.size, data: new Uint8Array(file.buffer) },
    });
    return { ok: true };
  }

  async deleteAttachment(id: string): Promise<ActionResult> {
    await this.prisma.purchaseAttachment.deleteMany({ where: { id } });
    return { ok: true };
  }
}
