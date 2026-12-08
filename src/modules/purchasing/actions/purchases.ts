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
  unitCost: z.coerce.number().min(0),
});

const purchaseSchema = z.object({
  supplierId: z.string().min(1),
  supplierInvoiceNo: z.string().trim().optional(),
  note: z.string().trim().optional(),
  receive: z.boolean().default(false),
  items: z.array(itemSchema).min(1),
});

export type PurchaseInput = {
  supplierId: string;
  supplierInvoiceNo?: string; // ເລກທີບິນຂອງຜູ້ສະໜອງ
  note?: string;
  receive?: boolean; // true = ຮັບເຂົ້າສະຕັອກທັນທີ
  items: {
    productId: string;
    unitId: string; // ຫົວໜ່ວຍຖານ ຫຼື ຫົວໜ່ວຍຂາຍຂອງສິນຄ້າ
    qty: number | string;
    unitCost: number | string; // ຕົ້ນທຶນ/ຫົວໜ່ວຍທີ່ເລືອກ (LAK)
  }[];
};

type Tx = Prisma.TransactionClient;

/** ຮັບເຂົ້າສະຕັອກ: ບວກ stockQty + ຄິດຕົ້ນທຶນສະເລ່ຍໃໝ່ + ບັນທຶກ ledger */
async function applyReceive(tx: Tx, purchaseId: string, userId: string) {
  const purchase = await tx.purchase.findUniqueOrThrow({
    where: { id: purchaseId },
    include: { items: true },
  });
  if (purchase.status !== "DRAFT") throw new Error("NOT_DRAFT");

  for (const item of purchase.items) {
    const product = await tx.product.findUniqueOrThrow({
      where: { id: item.productId },
      select: { stockQty: true, costPrice: true },
    });
    const qtyBase = Number(item.qtyBase);
    const costPerBase = Number(item.totalCost) / qtyBase;
    // ຕົ້ນທຶນສະເລ່ຍແບບຖ່ວງນ້ຳໜັກ (ສະຕັອກຕິດລົບໃຫ້ຖືວ່າ 0)
    const oldQty = Math.max(Number(product.stockQty), 0);
    const newCost =
      (oldQty * Number(product.costPrice) + qtyBase * costPerBase) /
      (oldQty + qtyBase);
    const newBalance = Number(product.stockQty) + qtyBase;

    await tx.product.update({
      where: { id: item.productId },
      data: {
        stockQty: { increment: item.qtyBase },
        costPrice: new Prisma.Decimal(newCost.toFixed(2)),
      },
    });
    await tx.stockMovement.create({
      data: {
        productId: item.productId,
        userId,
        type: "PURCHASE",
        qtyBase: item.qtyBase,
        balance: new Prisma.Decimal(newBalance.toFixed(4)),
        refType: "purchase",
        refId: purchase.id,
      },
    });
  }

  await tx.purchase.update({
    where: { id: purchaseId },
    data: { status: "RECEIVED", receivedAt: new Date() },
  });
}

export async function createPurchase(input: PurchaseInput): Promise<ActionResult> {
  const session = await requireApp("purchasing", "EDIT");
  const parsed = purchaseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { supplierId, supplierInvoiceNo, note, receive, items } = parsed.data;

  // ແປງທຸກລາຍການເປັນຫົວໜ່ວຍຖານ + snapshot ຊື່ຫົວໜ່ວຍ
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) } },
    include: { baseUnit: true, units: { include: { unit: true } } },
  });
  const rows: {
    productId: string;
    unitName: string;
    qty: number;
    qtyBase: number;
    unitCost: number;
    totalCost: number;
  }[] = [];
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) return { ok: false, error: "ບໍ່ພົບສິນຄ້າ" };
    let factor = 1;
    let unitName = product.baseUnit.name;
    if (item.unitId !== product.baseUnitId) {
      const pu = product.units.find((u) => u.unitId === item.unitId);
      if (!pu) return { ok: false, error: "ຫົວໜ່ວຍບໍ່ຖືກຕ້ອງ" };
      factor = Number(pu.factor);
      unitName = pu.unit.name;
    }
    rows.push({
      productId: item.productId,
      unitName,
      qty: item.qty,
      qtyBase: item.qty * factor,
      unitCost: item.unitCost,
      totalCost: item.qty * item.unitCost,
    });
  }
  const totalCost = rows.reduce((sum, r) => sum + r.totalCost, 0);

  try {
    await prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.create({
        data: {
          code: await nextCode(tx, "PO"),
          supplierId,
          userId: session.user.id,
          supplierInvoiceNo: supplierInvoiceNo || null,
          note: note || null,
          totalCost: new Prisma.Decimal(totalCost.toFixed(2)),
          items: { create: rows },
        },
      });
      if (receive) await applyReceive(tx, purchase.id, session.user.id);
    }, { timeout: 60_000, maxWait: 10_000 });
  } catch {
    return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidatePath("/purchasing/purchases");
  revalidatePath("/master/products");
  revalidatePath("/warehouse/stock");
  return { ok: true };
}

export async function receivePurchase(id: string): Promise<ActionResult> {
  const session = await requireApp("purchasing", "EDIT");
  try {
    await prisma.$transaction((tx) => applyReceive(tx, id, session.user.id), {
      timeout: 60_000,
      maxWait: 10_000,
    });
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error && e.message === "NOT_DRAFT"
          ? "ໃບຮັບນີ້ຖືກຮັບ ຫຼື ຍົກເລີກແລ້ວ"
          : "ຮັບເຂົ້າສະຕັອກບໍ່ສຳເລັດ",
    };
  }
  revalidatePath("/purchasing/purchases");
  revalidatePath("/master/products");
  revalidatePath("/warehouse/stock");
  return { ok: true };
}

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2MB (รูปถูกย่อฝั่งเบราว์เซอร์ก่อนแล้ว)

/** ແນບໃບບິນຜູ້ສະໜອງ (ຮູບ/PDF) — ເກັບໃນ DB ຕິດ backup ອັດຕະໂນມັດ */
export async function addPurchaseAttachment(
  formData: FormData
): Promise<ActionResult> {
  await requireApp("purchasing", "EDIT");
  const purchaseId = String(formData.get("purchaseId") ?? "");
  const file = formData.get("file");
  if (!purchaseId || !(file instanceof File) || file.size === 0) {
    return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  }
  if (!ALLOWED_MIME.includes(file.type)) {
    return { ok: false, error: "ຮັບສະເພາະຮູບ (JPG/PNG/WebP) ຫຼື PDF" };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, error: "ໄຟລ໌ໃຫຍ່ເກີນ 2MB" };
  }
  const purchase = await prisma.purchase.findUnique({
    where: { id: purchaseId },
    select: { id: true },
  });
  if (!purchase) return { ok: false, error: "ບໍ່ພົບໃບຮັບ" };

  await prisma.purchaseAttachment.create({
    data: {
      purchaseId,
      filename: file.name || "attachment",
      mimeType: file.type,
      size: file.size,
      data: new Uint8Array(await file.arrayBuffer()),
    },
  });
  revalidatePath("/purchasing/purchases");
  return { ok: true };
}

export async function deletePurchaseAttachment(id: string): Promise<ActionResult> {
  await requireApp("purchasing", "MANAGE");
  await prisma.purchaseAttachment.delete({ where: { id } });
  revalidatePath("/purchasing/purchases");
  return { ok: true };
}

export async function cancelPurchase(id: string): Promise<ActionResult> {
  await requireApp("purchasing", "MANAGE");
  const purchase = await prisma.purchase.findUnique({ where: { id } });
  if (!purchase) return { ok: false, error: "ບໍ່ພົບໃບຮັບ" };
  if (purchase.status !== "DRAFT") {
    // ຮັບເຂົ້າແລ້ວຕ້ອງໃຊ້ການປັບປຸງສະຕັອກແກ້ໄຂແທນ
    return { ok: false, error: "ຍົກເລີກໄດ້ສະເພາະໃບຮ່າງ" };
  }
  await prisma.purchase.update({
    where: { id },
    data: { status: "CANCELLED" },
  });
  revalidatePath("/purchasing/purchases");
  return { ok: true };
}
