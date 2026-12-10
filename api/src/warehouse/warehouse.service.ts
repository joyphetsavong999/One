import { Injectable } from "@nestjs/common";
import { Prisma } from "@one/domain/generated/prisma/client";
import type { ActionResult } from "@one/domain/result";
import { audit } from "@one/domain/audit";
import { nextCode } from "@one/domain/codes";
import { setStockCount } from "@one/domain/warehouse/stock";
import { adjustSchema, saveCountSchema, startCountSchema } from "@one/domain/warehouse/schemas";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ປັບສະຕັອກ ແລະຮອບນັບສະຕັອກ */
@Injectable()
export class WarehouseService {
  constructor(private readonly prisma: PrismaService) {}

  async adjust(user: ApiUser, input: unknown): Promise<ActionResult> {
    const parsed = adjustSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
    const { productId, actualQty, note } = parsed.data;
    try {
      await this.prisma.$transaction(async (tx) => {
        const diff = await setStockCount(tx, { productId, userId: user.id, actualQty, note: note || undefined });
        if (diff !== 0) {
          await audit(tx, {
            userId: user.id,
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
    return { ok: true };
  }

  /** ເລີ່ມຮອບນັບ: snapshot ສະຕັອກໃນລະບົບຂອງສິນຄ້າທີ່ເປີດໃຊ້ (ທັງໝົດ ຫຼື ໝວດດຽວ) */
  async startCount(user: ApiUser, input: unknown): Promise<ActionResult & { id?: string }> {
    const parsed = startCountSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
    const products = await this.prisma.product.findMany({
      where: { isActive: true, ...(parsed.data.categoryId ? { categoryId: parsed.data.categoryId } : {}) },
      select: { id: true, stockQty: true },
    });
    if (products.length === 0) return { ok: false, error: "ບໍ່ມີສິນຄ້າໃຫ້ນັບ" };
    let id = "";
    await this.prisma.$transaction(async (tx) => {
      const count = await tx.stockCount.create({
        data: {
          code: await nextCode(tx, "SC"),
          note: parsed.data.note || null,
          userId: user.id,
          items: { create: products.map((p) => ({ productId: p.id, systemQty: p.stockQty })) },
        },
      });
      id = count.id;
      await audit(tx, { userId: user.id, action: "stockCount.start", refType: "stockCount", refId: count.id, detail: { code: count.code, items: products.length } });
    });
    return { ok: true, id };
  }

  /** ບັນທຶກຈຳນວນນັບໄດ້ (ບັນທຶກເທື່ອລະໜ້ອຍໄດ້ ລະຫວ່າງນັບ) */
  async saveCount(countId: string, input: unknown): Promise<ActionResult> {
    const parsed = saveCountSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຖືກຕ້ອງ" };
    const count = await this.prisma.stockCount.findUnique({ where: { id: countId } });
    if (!count || count.status !== "COUNTING") return { ok: false, error: "ຮອບນັບນີ້ປິດແລ້ວ" };
    await this.prisma.$transaction(
      parsed.data.entries.map((e) =>
        this.prisma.stockCountItem.updateMany({
          where: { id: e.itemId, countId: count.id },
          data: { countedQty: e.countedQty === null ? null : new Prisma.Decimal(e.countedQty.toFixed(4)) },
        })
      )
    );
    return { ok: true };
  }

  /**
   * ປັບສະຕັອກຕາມຈຳນວນນັບ: ລາຍການທີ່ນັບແລ້ວ → ສະຕັອກ = ນັບໄດ້ (ADJUST)
   * ລາຍການທີ່ຍັງບໍ່ນັບ ບໍ່ແຕະ
   */
  async postCount(user: ApiUser, countId: string): Promise<ActionResult & { adjusted?: number }> {
    const count = await this.prisma.stockCount.findUnique({ where: { id: countId }, include: { items: true } });
    if (!count || count.status !== "COUNTING") return { ok: false, error: "ຮອບນັບນີ້ປິດແລ້ວ" };
    let adjusted = 0;
    const diffs: { productId: string; diff: number }[] = [];
    await this.prisma.$transaction(
      async (tx) => {
        for (const it of count.items) {
          if (it.countedQty === null) continue;
          const diff = await setStockCount(tx, {
            productId: it.productId,
            userId: user.id,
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
          userId: user.id,
          action: "stockCount.post",
          refType: "stockCount",
          refId: countId,
          detail: { code: count.code, adjusted, diffs },
        });
      },
      { timeout: 120_000, maxWait: 10_000 }
    );
    return { ok: true, adjusted };
  }

  async cancelCount(user: ApiUser, countId: string): Promise<ActionResult> {
    const count = await this.prisma.stockCount.findUnique({ where: { id: countId } });
    if (!count || count.status !== "COUNTING") return { ok: false, error: "ຮອບນັບນີ້ປິດແລ້ວ" };
    await this.prisma.$transaction(async (tx) => {
      await tx.stockCount.update({ where: { id: countId }, data: { status: "CANCELLED" } });
      await audit(tx, { userId: user.id, action: "stockCount.cancel", refType: "stockCount", refId: countId, detail: { code: count.code } });
    });
    return { ok: true };
  }
}
