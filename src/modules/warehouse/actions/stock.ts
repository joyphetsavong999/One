"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/core/audit";
import { prisma } from "@/core/db/prisma";
import { setStockCount } from "@/modules/warehouse/server";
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
      const diff = await setStockCount(tx, { productId, userId: session.user.id, actualQty, note: note || undefined });
      if (diff !== 0) {
        await audit(tx, {
          userId: session.user.id,
          action: "stock.adjust",
          refType: "product",
          refId: productId,
          detail: { actualQty, diff, note: note || null },
        });
      }
    });
  } catch {
    return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidatePath("/warehouse/stock");
  revalidatePath("/master/products");
  revalidatePath("/retail/pos");
  return { ok: true };
}
