"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { nextCode } from "@/core/codes";

const itemSchema = z.object({
  productId: z.string().min(1),
  unitId: z.string().min(1),
  qty: z.coerce.number().positive(),
  unitPrice: z.coerce.number().min(0),
});

const quoteSchema = z.object({
  customerId: z.string().nullable().optional(),
  customerName: z.string().trim().optional(),
  customerPhone: z.string().trim().optional(),
  customerAddress: z.string().trim().optional(),
  shipAddress: z.string().trim().optional(),
  shipPhone: z.string().trim().optional(),
  transport: z.string().trim().optional(),
  discount: z.coerce.number().min(0).default(0),
  note: z.string().trim().optional(),
  items: z.array(itemSchema).min(1),
});

export type QuoteInput = {
  customerId?: string | null;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  shipAddress?: string;
  shipPhone?: string;
  transport?: string;
  discount?: number | string;
  note?: string;
  items: {
    productId: string;
    unitId: string;
    qty: number | string;
    unitPrice: number | string;
  }[];
};

export async function createQuotation(input: QuoteInput): Promise<ActionResult> {
  const session = await requireApp("wholesale", "EDIT");
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const {
    customerId,
    customerName,
    customerPhone,
    customerAddress,
    shipAddress,
    shipPhone,
    transport,
    discount,
    note,
    items,
  } = parsed.data;

  // snapshot ຊື່ຫົວໜ່ວຍ (ບໍ່ແຕະສະຕັອກ — ເປັນພຽງໃບສະເໜີ)
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) } },
    include: { baseUnit: true, units: { include: { unit: true } } },
  });
  const rows: {
    productId: string;
    unitId: string;
    unitName: string;
    qty: number;
    unitPrice: number;
    total: number;
  }[] = [];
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
    await prisma.$transaction(async (tx) => {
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
          userId: session.user.id,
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
  revalidatePath("/wholesale/quotes");
  return { ok: true };
}

export async function cancelQuotation(id: string): Promise<ActionResult> {
  await requireApp("wholesale", "EDIT");
  const quote = await prisma.quotation.findUnique({ where: { id } });
  if (!quote) return { ok: false, error: "ບໍ່ພົບໃບສະເໜີ" };
  if (quote.status !== "OPEN")
    return { ok: false, error: "ຍົກເລີກໄດ້ສະເພາະໃບທີ່ຍັງລໍຖ້າ" };
  await prisma.quotation.update({
    where: { id },
    data: { status: "CANCELLED" },
  });
  revalidatePath("/wholesale/quotes");
  return { ok: true };
}
