"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { nextCode } from "@/core/codes";
import { requireApp, type ActionResult } from "@/core/access/guard";
import { setStockCount } from "@/modules/warehouse/server";

function revalidate() {
  revalidatePath("/warehouse", "layout");
  revalidatePath("/master/products");
  revalidatePath("/retail/pos");
}

/** ເລີ່ມຮອບນັບ: snapshot ສະຕັອກໃນລະບົບຂອງສິນຄ້າທີ່ເປີດໃຊ້ (ທັງໝົດ ຫຼື ໝວດດຽວ) */
export async function startStockCount(input: { note?: string; categoryId?: string }): Promise<ActionResult & { id?: string }> {
  const session = await requireApp("warehouse", "EDIT");
  const parsed = z
    .object({ note: z.string().trim().max(200).optional(), categoryId: z.string().optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  const products = await prisma.product.findMany({
    where: { isActive: true, ...(parsed.data.categoryId ? { categoryId: parsed.data.categoryId } : {}) },
    select: { id: true, stockQty: true },
  });
  if (products.length === 0) return { ok: false, error: "ບໍ່ມີສິນຄ້າໃຫ້ນັບ" };
  let id = "";
  await prisma.$transaction(async (tx) => {
    const count = await tx.stockCount.create({
      data: {
        code: await nextCode(tx, "SC"),
        note: parsed.data.note || null,
        userId: session.user.id,
        items: { create: products.map((p) => ({ productId: p.id, systemQty: p.stockQty })) },
      },
    });
    id = count.id;
    await audit(tx, { userId: session.user.id, action: "stockCount.start", refType: "stockCount", refId: count.id, detail: { code: count.code, items: products.length } });
  });
  revalidate();
  return { ok: true, id };
}

const saveSchema = z.object({
  countId: z.string().min(1),
  entries: z.array(z.object({ itemId: z.string().min(1), countedQty: z.coerce.number().min(0).nullable() })),
});

/** ບັນທຶກຈຳນວນນັບໄດ້ (ບັນທຶກເທື່ອລະໜ້ອຍໄດ້ ລະຫວ່າງນັບ) */
export async function saveCountedQty(input: z.input<typeof saveSchema>): Promise<ActionResult> {
  await requireApp("warehouse", "EDIT");
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
  const count = await prisma.stockCount.findUnique({ where: { id: parsed.data.countId } });
  if (!count || count.status !== "COUNTING") return { ok: false, error: "ຮອບນັບນີ້ປິດແລ້ວ" };
  await prisma.$transaction(
    parsed.data.entries.map((e) =>
      prisma.stockCountItem.updateMany({
        where: { id: e.itemId, countId: count.id },
        data: { countedQty: e.countedQty === null ? null : new Prisma.Decimal(e.countedQty.toFixed(4)) },
      })
    )
  );
  revalidatePath(`/warehouse/counts/${count.id}`);
  return { ok: true };
}

/**
 * ປັບສະຕັອກຕາມຈຳນວນນັບ (ສິດ MANAGE ໃນແອັບສາງ): ລາຍການທີ່ນັບແລ້ວ → ສະຕັອກ = ນັບໄດ້ (ADJUST)
 * ລາຍການທີ່ຍັງບໍ່ນັບ ບໍ່ແຕະ
 */
export async function postStockCount(countId: string): Promise<ActionResult & { adjusted?: number }> {
  const session = await requireApp("warehouse", "MANAGE");
  const count = await prisma.stockCount.findUnique({ where: { id: countId }, include: { items: true } });
  if (!count || count.status !== "COUNTING") return { ok: false, error: "ຮອບນັບນີ້ປິດແລ້ວ" };
  let adjusted = 0;
  const diffs: { productId: string; diff: number }[] = [];
  await prisma.$transaction(
    async (tx) => {
      for (const it of count.items) {
        if (it.countedQty === null) continue;
        const diff = await setStockCount(tx, {
          productId: it.productId,
          userId: session.user.id,
          actualQty: Number(it.countedQty),
          note: `ນັບສະຕັອກ ${count.code}`,
        });
        if (diff !== 0) {
          adjusted += 1;
          diffs.push({ productId: it.productId, diff });
        }
      }
      await tx.stockCount.update({ where: { id: countId }, data: { status: "POSTED", postedAt: new Date() } });
      await audit(tx, {
        userId: session.user.id,
        action: "stockCount.post",
        refType: "stockCount",
        refId: countId,
        detail: { code: count.code, adjusted, diffs },
      });
    },
    { timeout: 120_000, maxWait: 10_000 }
  );
  revalidate();
  return { ok: true, adjusted };
}

export async function cancelStockCount(countId: string): Promise<ActionResult> {
  const session = await requireApp("warehouse", "MANAGE");
  const count = await prisma.stockCount.findUnique({ where: { id: countId } });
  if (!count || count.status !== "COUNTING") return { ok: false, error: "ຮອບນັບນີ້ປິດແລ້ວ" };
  await prisma.$transaction(async (tx) => {
    await tx.stockCount.update({ where: { id: countId }, data: { status: "CANCELLED" } });
    await audit(tx, { userId: session.user.id, action: "stockCount.cancel", refType: "stockCount", refId: countId, detail: { code: count.code } });
  });
  revalidate();
  return { ok: true };
}
