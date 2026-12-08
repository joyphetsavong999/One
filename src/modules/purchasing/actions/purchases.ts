"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { receiveStock } from "@/modules/warehouse/server";
import { audit } from "@/core/audit";
import { prisma } from "@/core/db/prisma";
import { AccountingError, postJournal, receiptLines } from "@/modules/accounting/server";
import { requireAnyApp, requireApp, type ActionResult } from "@/core/access/guard";
import { notify } from "@/core/notify";
import { buildPurchaseRows, createPurchaseOrder } from "@/modules/purchasing/server";
import { poStatusAfterReceipt, remainingToReceive } from "@/modules/purchasing/lib/po";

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
  expectedAt: z.string().trim().optional(), // YYYY-MM-DD ກຳນົດຮັບເຄື່ອງ
  items: z.array(itemSchema).min(1),
});

export type PurchaseInput = {
  supplierId: string;
  supplierInvoiceNo?: string; // ເລກທີບິນຂອງຜູ້ສະໜອງ
  note?: string;
  expectedAt?: string;
  items: {
    productId: string;
    unitId: string; // ຫົວໜ່ວຍຖານ ຫຼື ຫົວໜ່ວຍຂາຍຂອງສິນຄ້າ
    qty: number | string;
    unitCost: number | string; // ຕົ້ນທຶນ/ຫົວໜ່ວຍທີ່ເລືອກ (LAK)
  }[];
};

function parseDate(v?: string): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function revalidate() {
  revalidatePath("/purchasing", "layout");
  revalidatePath("/warehouse", "layout");
  revalidatePath("/master/products");
}

/** ສ້າງໃບສັ່ງຊື້ → ສະຖານະ "ລໍຖ້າອະນຸມັດ" (ທຸກ PO ຕ້ອງອະນຸມັດກ່ອນສົ່ງໃຫ້ຜູ້ສະໜອງ) */
export async function createPurchase(input: PurchaseInput): Promise<ActionResult> {
  const session = await requireApp("purchasing", "EDIT");
  const parsed = purchaseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { supplierId, supplierInvoiceNo, note, expectedAt, items } = parsed.data;
  const built = await buildPurchaseRows(items);
  if (!built.ok) return built;
  try {
    await prisma.$transaction(async (tx) => {
      const po = await createPurchaseOrder(tx, {
        userId: session.user.id,
        supplierId,
        rows: built.rows,
        supplierInvoiceNo,
        note,
        expectedAt: parseDate(expectedAt),
      });
      await audit(tx, { userId: session.user.id, action: "purchase.create", refType: "purchase", refId: po.id, detail: { code: po.code } });
    });
  } catch {
    return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
  }
  revalidate();
  return { ok: true };
}

/** ອະນຸມັດ PO (ສິດ MANAGE ໃນແອັບຈັດຊື້) → "ສັ່ງແລ້ວ" ລໍຖ້າຮັບເຄື່ອງ + ແຈ້ງເຕືອນສາງ */
export async function approvePurchase(id: string): Promise<ActionResult> {
  const session = await requireApp("purchasing", "MANAGE");
  const po = await prisma.purchase.findUnique({ where: { id } });
  if (!po) return { ok: false, error: "ບໍ່ພົບໃບສັ່ງຊື້" };
  if (po.status !== "PENDING_APPROVAL" && po.status !== "DRAFT") {
    return { ok: false, error: "ໃບນີ້ບໍ່ໄດ້ລໍຖ້າອະນຸມັດ" };
  }
  await prisma.$transaction(async (tx) => {
    await tx.purchase.update({
      where: { id },
      data: { status: "ORDERED", approvedById: session.user.id, approvedAt: new Date() },
    });
    await audit(tx, { userId: session.user.id, action: "purchase.approve", refType: "purchase", refId: id, detail: { code: po.code } });
    await notify(tx, { app: "warehouse", level: "EDIT", type: "po.toReceive", subject: po.code, link: "/warehouse/receiving" });
  });
  revalidate();
  return { ok: true };
}

const receiveSchema = z.object({
  purchaseId: z.string().min(1),
  lines: z.array(z.object({ itemId: z.string().min(1), qty: z.coerce.number().min(0) })).min(1),
  supplierInvoiceNo: z.string().trim().optional(),
});

/**
 * ຮັບເຄື່ອງເຂົ້າສະຕັອກຕາມ PO (ຮັບເປັນງວດໄດ້). ໃຊ້ໄດ້ທັງຈາກແອັບສາງ ແລະແອັບຈັດຊື້.
 * ສະຕັອກ + ຕົ້ນທຶນສະເລ່ຍ → warehouse.receiveStock · ບັນທຶກລາຄາຜູ້ສະໜອງໄວ້ປຽບທຽບ
 */
export async function receivePurchase(input: z.input<typeof receiveSchema>): Promise<ActionResult> {
  const session = await requireAnyApp(["warehouse", "EDIT"], ["purchasing", "EDIT"]);
  const parsed = receiveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { purchaseId, lines, supplierInvoiceNo } = parsed.data;
  try {
    await prisma.$transaction(
      async (tx) => {
        const po = await tx.purchase.findUniqueOrThrow({ where: { id: purchaseId }, include: { items: true } });
        if (po.status !== "ORDERED" && po.status !== "PARTIAL") throw new Error("NOT_ORDERED");
        let any = false;
        let receivedCost = 0;
        for (const l of lines) {
          if (l.qty <= 0) continue;
          const item = po.items.find((i) => i.id === l.itemId);
          if (!item) throw new Error("NOT_FOUND");
          if (l.qty > remainingToReceive(item) + 1e-9) throw new Error("OVER");
          const perUnitBase = Number(item.qtyBase) / Number(item.qty); // ອັດຕາແປງຂອງຫົວໜ່ວຍທີ່ຊື້
          const qtyBase = new Prisma.Decimal((l.qty * perUnitBase).toFixed(4));
          const totalCost = new Prisma.Decimal((l.qty * Number(item.unitCost)).toFixed(2));
          await receiveStock(tx, { productId: item.productId, userId: session.user.id, qtyBase, totalCost, purchaseId });
          receivedCost += Number(totalCost);
          await tx.purchaseItem.update({
            where: { id: item.id },
            data: { qtyReceived: { increment: new Prisma.Decimal(l.qty.toFixed(4)) } },
          });
          await tx.supplierPrice.create({
            data: {
              supplierId: po.supplierId,
              productId: item.productId,
              unitCost: new Prisma.Decimal((Number(item.unitCost) / perUnitBase).toFixed(2)),
              purchaseId,
            },
          });
          any = true;
        }
        if (!any) throw new Error("EMPTY");
        // ລົງບັນຊີ: Dr ສິນຄ້າຄົງເຫຼືອ / Cr ເຈົ້າໜີ້
        await postJournal(tx, {
          refType: "purchase",
          refId: purchaseId,
          memo: `ຮັບເຄື່ອງ ${po.code}`,
          userId: session.user.id,
          lines: receiptLines(receivedCost),
        });
        const items = await tx.purchaseItem.findMany({ where: { purchaseId } });
        const status = poStatusAfterReceipt(items);
        await tx.purchase.update({
          where: { id: purchaseId },
          data: {
            status,
            ...(status === "RECEIVED" ? { receivedAt: new Date() } : {}),
            ...(supplierInvoiceNo ? { supplierInvoiceNo } : {}),
          },
        });
        await audit(tx, {
          userId: session.user.id,
          action: "purchase.receive",
          refType: "purchase",
          refId: purchaseId,
          detail: { code: po.code, status, lines },
        });
      },
      { timeout: 60_000, maxWait: 10_000 }
    );
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return {
      ok: false,
      error:
        m === "NOT_ORDERED"
          ? "ໃບນີ້ຍັງບໍ່ໄດ້ອະນຸມັດ ຫຼືຮັບຄົບແລ້ວ"
          : m === "OVER"
            ? "ຈຳນວນເກີນທີ່ຍັງເຫຼືອໃນ PO"
            : m === "EMPTY"
              ? "ກະລຸນາໃສ່ຈຳນວນຢ່າງໜ້ອຍ 1 ລາຍການ"
              : e instanceof AccountingError
                ? e.message
                : "ຮັບເຂົ້າສະຕັອກບໍ່ສຳເລັດ",
    };
  }
  revalidate();
  revalidatePath("/retail/pos");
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
  const session = await requireApp("purchasing", "MANAGE");
  const purchase = await prisma.purchase.findUnique({ where: { id } });
  if (!purchase) return { ok: false, error: "ບໍ່ພົບໃບຮັບ" };
  if (!["DRAFT", "PENDING_APPROVAL", "ORDERED"].includes(purchase.status)) {
    // ຮັບເຂົ້າແລ້ວ (ບາງສ່ວນ ຫຼືຄົບ) ຕ້ອງໃຊ້ການປັບປຸງສະຕັອກແກ້ໄຂແທນ
    return { ok: false, error: "ຍົກເລີກໄດ້ສະເພາະໃບທີ່ຍັງບໍ່ໄດ້ຮັບເຄື່ອງ" };
  }
  await prisma.$transaction(async (tx) => {
    await tx.purchase.update({ where: { id }, data: { status: "CANCELLED" } });
    await audit(tx, {
      userId: session.user.id,
      action: "purchase.cancel",
      refType: "purchase",
      refId: id,
      detail: { code: purchase.code },
    });
  });
  revalidatePath("/purchasing/purchases");
  return { ok: true };
}
