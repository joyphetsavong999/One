import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { nextCode } from "@one/domain/codes";
import { getOpenShift } from "@one/domain/retail/shift";
import { recordSale, type SaleResult } from "@one/domain/sales/record";
import { canApp } from "@one/domain/access/permissions";
import { orderStatusAfter, remainingQty } from "@one/domain/wholesale/order";
import { invoiceSchema } from "@one/domain/wholesale/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ໃບສັ່ງຂາຍ: ຢືນຢັນຈາກໃບສະເໜີ (ຈອງສະຕັອກ), ອອກບິນເປັນງວດ, ຍົກເລີກ */
@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * ລູກຄ້າຕົກລົງໃບສະເໜີລາຄາ → ຢືນຢັນເປັນໃບສັ່ງຂາຍ: ຈອງສະຕັອກຕັ້ງແຕ່ຕອນນີ້.
   * ຕ້ອງເປັນລູກຄ້າໃນລະບົບ (ໃຊ້ວົງເງິນເຄຣດິດ ແລະຕິດຕາມການສົ່ງ)
   */
  async fromQuote(user: ApiUser, quoteId: string): Promise<ActionResult & { code?: string }> {
    const quote = await this.prisma.quotation.findUnique({
      where: { id: quoteId },
      include: { items: true, salesOrder: { select: { id: true } } },
    });
    if (!quote) return { ok: false, error: "ບໍ່ພົບໃບສະເໜີລາຄາ" };
    if (quote.status !== "OPEN" || quote.salesOrder) return { ok: false, error: "ໃບສະເໜີນີ້ຖືກໃຊ້ແລ້ວ ຫຼືຍົກເລີກແລ້ວ" };
    if (!quote.customerId) return { ok: false, error: "ໃບສັ່ງຂາຍຕ້ອງເປັນລູກຄ້າໃນລະບົບ — ແກ້ໃບສະເໜີໃຫ້ເລືອກລູກຄ້າກ່ອນ" };

    // ແປງເປັນຫົວໜ່ວຍຖານ (ໃຊ້ຈອງສະຕັອກ)
    const products = await this.prisma.product.findMany({
      where: { id: { in: quote.items.map((i) => i.productId) } },
      select: { id: true, baseUnitId: true, units: { select: { unitId: true, factor: true } } },
    });
    const lines: Prisma.SalesOrderItemCreateWithoutOrderInput[] = [];
    for (const it of quote.items) {
      const p = products.find((x) => x.id === it.productId);
      if (!p) return { ok: false, error: "ບໍ່ພົບສິນຄ້າ" };
      const factor = it.unitId === p.baseUnitId ? 1 : Number(p.units.find((u) => u.unitId === it.unitId)?.factor ?? NaN);
      if (!Number.isFinite(factor)) return { ok: false, error: "ຫົວໜ່ວຍບໍ່ຖືກຕ້ອງ" };
      lines.push({
        product: { connect: { id: it.productId } },
        unitId: it.unitId,
        unitName: it.unitName,
        qty: it.qty,
        qtyBase: new Prisma.Decimal((Number(it.qty) * factor).toFixed(4)),
        unitPrice: it.unitPrice,
        total: it.total,
      });
    }

    let code = "";
    await this.prisma.$transaction(async (tx) => {
      code = await nextCode(tx, "SO");
      const order = await tx.salesOrder.create({
        data: {
          code,
          customerId: quote.customerId!,
          quotationId: quote.id,
          userId: user.id,
          subtotal: quote.subtotal,
          discount: quote.discount,
          total: quote.total,
          shipAddress: quote.shipAddress,
          shipPhone: quote.shipPhone,
          transport: quote.transport,
          note: quote.note,
          items: { create: lines },
        },
      });
      await tx.quotation.update({ where: { id: quote.id }, data: { status: "ACCEPTED" } });
      await audit(tx, {
        userId: user.id,
        action: "salesOrder.create",
        refType: "salesOrder",
        refId: order.id,
        detail: { code, quote: quote.code, total: Number(quote.total) },
      });
    });
    return { ok: true, code };
  }

  /**
   * ອອກບິນ (ສົ່ງເປັນງວດໄດ້) ຈາກໃບສັ່ງຂາຍ: ຈຳນວນແຕ່ລະລາຍການ ≤ ທີ່ຍັງເຫຼືອ.
   * ສະຕັອກທີ່ຈອງໄວ້ໃຫ້ໃບນີ້ ໃຊ້ໄດ້ (ບໍ່ນັບເປັນຈອງຂອງຄົນອື່ນ). ຊ່ອງທາງ = ຂາຍສົ່ງ.
   * ສ່ວນຫຼຸດຂອງໃບສັ່ງຂາຍ ແບ່ງຕາມສັດສ່ວນມູນຄ່າຂອງງວດນັ້ນ.
   */
  async invoice(user: ApiUser, orderId: string, input: unknown): Promise<SaleResult> {
    const parsed = invoiceSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { lines, payments, vehicleNo, deliveryDate, note } = parsed.data;

    const order = await this.prisma.salesOrder.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) return { ok: false, error: "ບໍ່ພົບໃບສັ່ງຂາຍ" };
    if (order.status !== "OPEN" && order.status !== "PARTIAL") return { ok: false, error: "ໃບສັ່ງຂາຍນີ້ປິດແລ້ວ" };

    const picked: { item: (typeof order.items)[number]; qty: number }[] = [];
    for (const l of lines) {
      if (l.qty <= 0) continue;
      const item = order.items.find((i) => i.id === l.itemId);
      if (!item) return { ok: false, error: "ບໍ່ພົບລາຍການ" };
      if (l.qty > remainingQty(item) + 1e-9) return { ok: false, error: "ຈຳນວນເກີນທີ່ຍັງເຫຼືອໃນໃບສັ່ງຂາຍ" };
      picked.push({ item, qty: l.qty });
    }
    if (picked.length === 0) return { ok: false, error: "ກະລຸນາໃສ່ຈຳນວນຢ່າງໜ້ອຍ 1 ລາຍການ" };

    const lineTotal = picked.reduce((sum, p) => sum + p.qty * Number(p.item.unitPrice), 0);
    const subtotal = Number(order.subtotal);
    const discount = subtotal > 0 ? Math.round(Number(order.discount) * (lineTotal / subtotal) * 100) / 100 : 0;

    const shift = await getOpenShift(this.prisma, user.id); // ມີກະເປີດ → ເງິນສົດນັບເຂົ້າກະ
    // ການຈອງຂອງໃບນີ້ເອງນັບເປັນພ້ອມຂາຍ. ເກີນນັ້ນ: ສະເພາະຂາຍສົ່ງ MANAGE ທີ່ໝາຍອະນຸຍາດ
    const allowOversell = parsed.data.allowOversell === true && canApp(user.access, "wholesale", "MANAGE");

    return recordSale(
      this.prisma,
      user.id,
      {
        customerId: order.customerId,
        discount,
        note: note || `${order.code}`,
        items: picked.map((p) => ({
          productId: p.item.productId,
          unitId: p.item.unitId,
          qty: p.qty,
          unitPrice: Number(p.item.unitPrice),
        })),
        payments,
        shipAddress: order.shipAddress ?? undefined,
        shipPhone: order.shipPhone ?? undefined,
        transport: order.transport ?? undefined,
        vehicleNo,
        deliveryDate,
      },
      {
        shiftId: shift?.id ?? null,
        channel: "WHOLESALE",
        salesOrderId: order.id,
        stockCheck: { excludeOrderId: order.id, allowOversell },
        afterCreate: async (tx, saleId) => {
          for (const p of picked) {
            await tx.salesOrderItem.update({
              where: { id: p.item.id },
              data: { deliveredQty: { increment: new Prisma.Decimal(p.qty.toFixed(4)) } },
            });
          }
          const items = await tx.salesOrderItem.findMany({ where: { orderId: order.id } });
          await tx.salesOrder.update({ where: { id: order.id }, data: { status: orderStatusAfter(items) } });
          await audit(tx, {
            userId: user.id,
            action: "salesOrder.invoice",
            refType: "salesOrder",
            refId: order.id,
            detail: { code: order.code, saleId, lines: picked.map((p) => ({ itemId: p.item.id, qty: p.qty })) },
          });
        },
      }
    );
  }

  /** ຍົກເລີກໃບສັ່ງຂາຍ: ປ່ອຍສະຕັອກທີ່ຈອງໄວ້ (ສ່ວນທີ່ອອກບິນແລ້ວ ບໍ່ກະທົບ) */
  async cancel(user: ApiUser, id: string): Promise<ActionResult> {
    const order = await this.prisma.salesOrder.findUnique({ where: { id } });
    if (!order) return { ok: false, error: "ບໍ່ພົບໃບສັ່ງຂາຍ" };
    if (order.status === "DELIVERED" || order.status === "CANCELLED") return { ok: false, error: "ໃບສັ່ງຂາຍນີ້ປິດແລ້ວ" };
    await this.prisma.$transaction(async (tx) => {
      await tx.salesOrder.update({ where: { id }, data: { status: "CANCELLED" } });
      await audit(tx, { userId: user.id, action: "salesOrder.cancel", refType: "salesOrder", refId: id, detail: { code: order.code } });
    });
    return { ok: true };
  }
}
