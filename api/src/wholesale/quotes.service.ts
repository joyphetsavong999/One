import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { nextCode } from "@one/domain/codes";
import { quoteSchema } from "@one/domain/wholesale/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ໃບສະເໜີລາຄາ (ບໍ່ແຕະສະຕັອກ) */
@Injectable()
export class QuotesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = quoteSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { customerId, customerName, customerPhone, customerAddress, shipAddress, shipPhone, transport, discount, note, items } = parsed.data;

    // snapshot ຊື່ຫົວໜ່ວຍ (ບໍ່ແຕະສະຕັອກ — ເປັນພຽງໃບສະເໜີ)
    const products = await this.prisma.product.findMany({
      where: { id: { in: items.map((i) => i.productId) } },
      include: { baseUnit: true, units: { include: { unit: true } } },
    });
    const rows: { productId: string; unitId: string; unitName: string; qty: number; unitPrice: number; total: number }[] = [];
    for (const item of items) {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return { ok: false, error: "ບໍ່ພົບສິນຄ້າ" };
      let unitName = product.baseUnit.name;
      if (item.unitId !== product.baseUnitId) {
        const pu = product.units.find((u) => u.unitId === item.unitId);
        if (!pu) return { ok: false, error: "ຫົວໜ່ວຍບໍ່ຖືກຕ້ອງ" };
        unitName = pu.unit.name;
      }
      rows.push({
        productId: item.productId,
        unitId: item.unitId,
        unitName,
        qty: item.qty,
        unitPrice: item.unitPrice,
        total: item.qty * item.unitPrice,
      });
    }
    const subtotal = rows.reduce((sum, r) => sum + r.total, 0);
    const total = subtotal - discount;
    if (total < 0) return { ok: false, error: "ສ່ວນຫຼຸດເກີນຍອດ" };

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.quotation.create({
          data: {
            code: await nextCode(tx, "QT"),
            customerId: customerId || null,
            customerName: customerId ? null : customerName || null,
            customerPhone: customerPhone || null,
            customerAddress: customerAddress || null,
            shipAddress: shipAddress || null,
            shipPhone: shipPhone || null,
            transport: transport || null,
            userId: user.id,
            subtotal: new Prisma.Decimal(subtotal.toFixed(2)),
            discount: new Prisma.Decimal(discount.toFixed(2)),
            total: new Prisma.Decimal(total.toFixed(2)),
            note: note || null,
            items: {
              create: rows.map((r) => ({
                productId: r.productId,
                unitId: r.unitId,
                unitName: r.unitName,
                qty: r.qty,
                unitPrice: new Prisma.Decimal(r.unitPrice.toFixed(2)),
                total: new Prisma.Decimal(r.total.toFixed(2)),
              })),
            },
          },
        });
      });
    } catch {
      return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }

  async cancel(id: string): Promise<ActionResult> {
    const quote = await this.prisma.quotation.findUnique({ where: { id } });
    if (!quote) return { ok: false, error: "ບໍ່ພົບໃບສະເໜີ" };
    if (quote.status !== "OPEN") return { ok: false, error: "ຍົກເລີກໄດ້ສະເພາະໃບທີ່ຍັງລໍຖ້າ" };
    await this.prisma.quotation.update({ where: { id }, data: { status: "CANCELLED" } });
    return { ok: true };
  }
}
