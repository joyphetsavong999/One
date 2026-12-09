import { Injectable } from "@nestjs/common";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { customerSchema, nameSchema, productSchema } from "@one/domain/master/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ສິນຄ້າ, ໝວດ, ຫົວໜ່ວຍ ແລະລູກຄ້າ */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  // ── ໝວດສິນຄ້າ / ຫົວໜ່ວຍ ──
  async saveName(kind: "category" | "unit", input: unknown): Promise<ActionResult> {
    const parsed = nameSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ກະລຸນາປ້ອນຊື່" };
    const { id, name } = parsed.data;
    try {
      if (kind === "category") {
        if (id) await this.prisma.category.update({ where: { id }, data: { name } });
        else await this.prisma.category.create({ data: { name } });
      } else {
        if (id) await this.prisma.unit.update({ where: { id }, data: { name } });
        else await this.prisma.unit.create({ data: { name } });
      }
    } catch {
      return { ok: false, error: "ຊື່ນີ້ມີຢູ່ແລ້ວ" };
    }
    return { ok: true };
  }

  async deleteCategory(id: string): Promise<ActionResult> {
    if ((await this.prisma.product.count({ where: { categoryId: id } })) > 0) return { ok: false, error: "ລຶບບໍ່ໄດ້ — ມີສິນຄ້າໃນໝວດນີ້" };
    await this.prisma.category.delete({ where: { id } });
    return { ok: true };
  }

  async deleteUnit(id: string): Promise<ActionResult> {
    const [baseCount, unitCount] = await Promise.all([
      this.prisma.product.count({ where: { baseUnitId: id } }),
      this.prisma.productUnit.count({ where: { unitId: id } }),
    ]);
    if (baseCount + unitCount > 0) return { ok: false, error: "ລຶບບໍ່ໄດ້ — ມີສິນຄ້າໃຊ້ຫົວໜ່ວຍນີ້" };
    await this.prisma.unit.delete({ where: { id } });
    return { ok: true };
  }

  // ── ລູກຄ້າ ──
  async saveCustomer(input: unknown): Promise<ActionResult> {
    const parsed = customerSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { id, ...rest } = parsed.data;
    const data = {
      ...rest,
      phone: rest.phone || null,
      address: rest.address || null,
      taxId: rest.taxId || null,
      note: rest.note || null,
    };
    if (id) await this.prisma.customer.update({ where: { id }, data });
    else await this.prisma.customer.create({ data });
    return { ok: true };
  }

  /** ມີປະຫວັດຂາຍ → ປິດໃຊ້ງານແທນລຶບ */
  async deleteCustomer(id: string): Promise<ActionResult> {
    if ((await this.prisma.sale.count({ where: { customerId: id } })) > 0) {
      await this.prisma.customer.update({ where: { id }, data: { isActive: false } });
    } else {
      await this.prisma.customer.delete({ where: { id } });
    }
    return { ok: true };
  }

  // ── ສິນຄ້າ ──
  async saveProduct(input: unknown): Promise<ActionResult> {
    const parsed = productSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { id, units, ...p } = parsed.data;
    const data = {
      ...p,
      barcode: p.barcode || null,
      size: p.size || null,
      description: p.description || null,
      weightPerUnit: p.weightPerUnit ?? null,
      image: p.image || null,
    };
    // ຫົວໜ່ວຍຂາຍເພີ່ມ ຕ້ອງບໍ່ຊ້ຳກັນເອງ ແລະບໍ່ຊ້ຳຫົວໜ່ວຍຖານ
    const unitIds = units.map((u) => u.unitId);
    if (new Set(unitIds).size !== unitIds.length || unitIds.includes(p.baseUnitId)) {
      return { ok: false, error: "ຫົວໜ່ວຍຂາຍຊ້ຳກັນ" };
    }
    try {
      if (id) {
        await this.prisma.$transaction(async (tx) => {
          await tx.product.update({ where: { id }, data });
          // sync ຫົວໜ່ວຍຂາຍ: ລຶບທີ່ຫາຍໄປ, ອັບເດດ/ສ້າງທີ່ເຫຼືອ
          await tx.productUnit.deleteMany({ where: { productId: id, unitId: { notIn: unitIds } } });
          for (const u of units) {
            await tx.productUnit.upsert({
              where: { productId_unitId: { productId: id, unitId: u.unitId } },
              update: { factor: u.factor, sellPrice: u.sellPrice, barcode: u.barcode || null },
              create: { productId: id, unitId: u.unitId, factor: u.factor, sellPrice: u.sellPrice, barcode: u.barcode || null },
            });
          }
        });
      } else {
        await this.prisma.product.create({
          data: {
            ...data,
            units: { create: units.map((u) => ({ unitId: u.unitId, factor: u.factor, sellPrice: u.sellPrice, barcode: u.barcode || null })) },
          },
        });
      }
    } catch (e) {
      return { ok: false, error: e instanceof Error && e.message.includes("Unique") ? "ລະຫັດສິນຄ້າ ຫຼື ບາໂຄດຊ້ຳ" : "ບັນທຶກບໍ່ສຳເລັດ" };
    }
    return { ok: true };
  }

  /** ມີປະຫວັດເຄື່ອນໄຫວສະຕັອກ → ປິດໃຊ້ງານແທນລຶບ */
  async deleteProduct(user: ApiUser, id: string): Promise<ActionResult> {
    const product = await this.prisma.product.findUnique({ where: { id }, select: { name: true, sku: true } });
    const refCount = await this.prisma.stockMovement.count({ where: { productId: id } });
    if (refCount > 0) await this.prisma.product.update({ where: { id }, data: { isActive: false } });
    else await this.prisma.product.delete({ where: { id } });
    await audit(this.prisma, {
      userId: user.id,
      action: refCount > 0 ? "product.deactivate" : "product.delete",
      refType: "product",
      refId: id,
      detail: { name: product?.name ?? null, sku: product?.sku ?? null },
    });
    return { ok: true };
  }
}
