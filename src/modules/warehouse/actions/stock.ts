"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";

const adjustSchema = z.object({
  productId: z.string().min(1),
  actualQty: z.coerce.number().min(0), // ຈຳນວນນັບຈິງ (ຫົວໜ່ວຍຖານ)
  note: z.string().trim().optional(),
});

export type AdjustInput = {
  productId: string;
  actualQty: number | string;
  note?: string;
};

export async function adjustStock(input: AdjustInput): Promise<ActionResult> {
  const session = await requireApp("warehouse", "MANAGE");
  const parsed = adjustSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { productId, actualQty, note } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUniqueOrThrow({
        where: { id: productId },
        select: { stockQty: true },
      });
      const diff = actualQty - Number(product.stockQty);
      if (diff === 0) return;

      await tx.product.update({
        where: { id: productId },
        data: { stockQty: new Prisma.Decimal(actualQty.toFixed(4)) },
      });
      await tx.stockMovement.create({
        data: {
          productId,
          userId: session.user.id,
          type: "ADJUST",
          qtyBase: new Prisma.Decimal(diff.toFixed(4)),
          balance: new Prisma.Decimal(actualQty.toFixed(4)),
          note: note || null,
        },
      });
    });
  } catch {
    return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidatePath("/warehouse/stock");
  revalidatePath("/master/products");
  revalidatePath("/retail/pos");
  return { ok: true };
}
