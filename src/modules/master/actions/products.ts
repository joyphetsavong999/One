"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/core/audit";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";

const productUnitSchema = z.object({
  unitId: z.string().min(1),
  factor: z.coerce.number().positive(),
  sellPrice: z.coerce.number().min(0),
  barcode: z.string().trim().optional(),
});

const productSchema = z.object({
  sku: z.string().trim().min(1),
  barcode: z.string().trim().optional(),
  name: z.string().trim().min(1),
  size: z.string().trim().optional(),
  description: z.string().trim().optional(),
  categoryId: z.string().min(1),
  baseUnitId: z.string().min(1),
  weightPerUnit: z.coerce.number().min(0).optional(),
  costPrice: z.coerce.number().min(0).default(0),
  sellPrice: z.coerce.number().min(0).default(0),
  minStock: z.coerce.number().min(0).default(0),
  isActive: z.boolean().default(true),
  image: z.string().trim().max(700000).optional(), // data URL (base64, ຫຍໍ້ແລ້ວ)
  units: z.array(productUnitSchema).default([]),
});

export type ProductInput = {
  id?: string;
  sku: string;
  barcode?: string;
  name: string;
  size?: string;
  description?: string;
  categoryId: string;
  baseUnitId: string;
  weightPerUnit?: number | string;
  costPrice?: number | string;
  sellPrice?: number | string;
  minStock?: number | string;
  isActive?: boolean;
  image?: string;
  units: {
    unitId: string;
    factor: number | string;
    sellPrice: number | string;
    barcode?: string;
  }[];
};

export async function saveProduct(input: ProductInput): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { units, ...p } = parsed.data;
  const data = {
    ...p,
    barcode: p.barcode || null,
    size: p.size || null,
    description: p.description || null,
    weightPerUnit: p.weightPerUnit ?? null,
    image: p.image || null,
  };
  // หน่วยขายเพิ่มต้องไม่ซ้ำกันเองและไม่ซ้ำหน่วยฐาน
  const unitIds = units.map((u) => u.unitId);
  if (new Set(unitIds).size !== unitIds.length || unitIds.includes(p.baseUnitId)) {
    return { ok: false, error: "ຫົວໜ່ວຍຂາຍຊ້ຳກັນ" };
  }

  try {
    if (input.id) {
      const id = input.id;
      await prisma.$transaction(async (tx) => {
        await tx.product.update({ where: { id }, data });
        // sync หน่วยขาย: ลบที่หายไป อัปเดต/สร้างที่เหลือ
        await tx.productUnit.deleteMany({
          where: { productId: id, unitId: { notIn: unitIds } },
        });
        for (const u of units) {
          await tx.productUnit.upsert({
            where: { productId_unitId: { productId: id, unitId: u.unitId } },
            update: {
              factor: u.factor,
              sellPrice: u.sellPrice,
              barcode: u.barcode || null,
            },
            create: {
              productId: id,
              unitId: u.unitId,
              factor: u.factor,
              sellPrice: u.sellPrice,
              barcode: u.barcode || null,
            },
          });
        }
      });
    } else {
      await prisma.product.create({
        data: {
          ...data,
          units: {
            create: units.map((u) => ({
              unitId: u.unitId,
              factor: u.factor,
              sellPrice: u.sellPrice,
              barcode: u.barcode || null,
            })),
          },
        },
      });
    }
  } catch (e) {
    const msg = e instanceof Error && e.message.includes("Unique")
      ? "ລະຫັດສິນຄ້າ ຫຼື ບາໂຄດຊ້ຳ"
      : "ບັນທຶກບໍ່ສຳເລັດ";
    return { ok: false, error: msg };
  }
  revalidatePath("/master/products");
  revalidatePath("/retail/pos");
  revalidatePath("/warehouse/stock");
  return { ok: true };
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  const session = await requireApp("master", "MANAGE");
  const product = await prisma.product.findUnique({ where: { id }, select: { name: true, sku: true } });
  const refCount = await prisma.stockMovement.count({
    where: { productId: id },
  });
  if (refCount > 0) {
    // มีประวัติเคลื่อนไหว — ปิดใช้งานแทนลบ
    await prisma.product.update({ where: { id }, data: { isActive: false } });
  } else {
    await prisma.product.delete({ where: { id } });
  }
  await audit(prisma, {
    userId: session.user.id,
    action: refCount > 0 ? "product.deactivate" : "product.delete",
    refType: "product",
    refId: id,
    detail: { name: product?.name ?? null, sku: product?.sku ?? null },
  });
  revalidatePath("/master/products");
  return { ok: true };
}
