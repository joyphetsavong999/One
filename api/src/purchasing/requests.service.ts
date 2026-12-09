import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { notify } from "@one/domain/notify";
import { nextCode } from "@one/domain/codes";
import { buildPurchaseRows, createPurchaseOrder } from "@one/domain/purchasing/orders";
import { requestSchema, supplierSchema, toPoSchema } from "@one/domain/purchasing/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ໃບຂໍຊື້ ແລະຜູ້ສະໜອງ */
@Injectable()
export class RequestsService {
  constructor(private readonly prisma: PrismaService) {}

  /** ໃບຂໍຊື້ (ຈາກສາງ ຫຼືຈັດຊື້) — ຈຳນວນເປັນຫົວໜ່ວຍຖານ. ແຈ້ງເຕືອນຝ່າຍຈັດຊື້ */
  async create(user: ApiUser, input: unknown): Promise<ActionResult & { code?: string }> {
    const parsed = requestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    let code = "";
    await this.prisma.$transaction(async (tx) => {
      code = await nextCode(tx, "PR");
      const pr = await tx.purchaseRequest.create({
        data: {
          code,
          requestedById: user.id,
          note: parsed.data.note || null,
          items: {
            create: parsed.data.items.map((i) => ({
              productId: i.productId,
              qtyBase: new Prisma.Decimal(i.qtyBase.toFixed(4)),
              note: i.note || null,
            })),
          },
        },
      });
      await audit(tx, { userId: user.id, action: "purchaseRequest.create", refType: "purchaseRequest", refId: pr.id, detail: { code } });
      await notify(tx, { app: "purchasing", level: "EDIT", type: "pr.new", subject: code, link: "/purchasing/requests" });
    });
    return { ok: true, code };
  }

  async reject(user: ApiUser, id: string): Promise<ActionResult> {
    const pr = await this.prisma.purchaseRequest.findUnique({ where: { id } });
    if (!pr || pr.status !== "OPEN") return { ok: false, error: "ໃບຂໍຊື້ນີ້ດຳເນີນການແລ້ວ" };
    await this.prisma.$transaction(async (tx) => {
      await tx.purchaseRequest.update({ where: { id }, data: { status: "REJECTED" } });
      await audit(tx, { userId: user.id, action: "purchaseRequest.reject", refType: "purchaseRequest", refId: id, detail: { code: pr.code } });
    });
    return { ok: true };
  }

  /** ຝ່າຍຈັດຊື້ເລືອກຜູ້ສະໜອງ + ລາຄາ → ສ້າງ PO (ລໍຖ້າອະນຸມັດ) ຈາກໃບຂໍຊື້ (ຫົວໜ່ວຍຖານ) */
  async toPurchase(user: ApiUser, requestId: string, input: unknown): Promise<ActionResult & { code?: string }> {
    const parsed = toPoSchema.safeParse(input);
    if (!parsed.success || !requestId) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { supplierId, expectedAt, items } = parsed.data;
    const pr = await this.prisma.purchaseRequest.findUnique({ where: { id: requestId } });
    if (!pr || pr.status !== "OPEN") return { ok: false, error: "ໃບຂໍຊື້ນີ້ດຳເນີນການແລ້ວ" };
    const built = await buildPurchaseRows(this.prisma, items.map((i) => ({ productId: i.productId, qty: i.qty, unitCost: i.unitCost })));
    if (!built.ok) return built;
    const due = expectedAt ? new Date(expectedAt) : null;
    let code = "";
    await this.prisma.$transaction(async (tx) => {
      const po = await createPurchaseOrder(tx, {
        userId: user.id,
        supplierId,
        rows: built.rows,
        expectedAt: due && !Number.isNaN(due.getTime()) ? due : null,
        requestId,
        note: pr.note ?? undefined,
      });
      code = po.code;
      await tx.purchaseRequest.update({ where: { id: requestId }, data: { status: "ORDERED" } });
      await audit(tx, { userId: user.id, action: "purchase.create", refType: "purchase", refId: po.id, detail: { code: po.code, request: pr.code } });
    });
    return { ok: true, code };
  }

  // ── ຜູ້ສະໜອງ (ບ່ອນດຽວທີ່ຈັດການຜູ້ສະໜອງ) ──
  async saveSupplier(input: unknown): Promise<ActionResult> {
    const parsed = supplierSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { id, ...rest } = parsed.data;
    const data = { ...rest, phone: rest.phone || null, address: rest.address || null, note: rest.note || null };
    if (id) await this.prisma.supplier.update({ where: { id }, data });
    else await this.prisma.supplier.create({ data });
    return { ok: true };
  }

  /** ມີປະຫວັດ PO → ປິດໃຊ້ງານແທນລຶບ */
  async deleteSupplier(id: string): Promise<ActionResult> {
    if ((await this.prisma.purchase.count({ where: { supplierId: id } })) > 0) {
      await this.prisma.supplier.update({ where: { id }, data: { isActive: false } });
    } else {
      await this.prisma.supplier.delete({ where: { id } });
    }
    return { ok: true };
  }
}
