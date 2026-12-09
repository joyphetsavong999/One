"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { notify } from "@/core/notify";
import { nextCode } from "@/core/codes";
import { requireAnyApp, requireApp, type ActionResult } from "@/core/access/guard";
import { buildPurchaseRows, createPurchaseOrder } from "@/modules/purchasing/server";

function revalidate() {
  revalidatePath("/purchasing", "layout");
  revalidatePath("/warehouse", "layout");
}

const requestSchema = z.object({
  note: z.string().trim().max(300).optional(),
  items: z
    .array(z.object({ productId: z.string().min(1), qtyBase: z.coerce.number().positive(), note: z.string().trim().max(200).optional() }))
    .min(1),
});

/** ໃບຂໍຊື້ (ຈາກສາງ ຫຼືຈັດຊື້) — ຈຳນວນເປັນຫົວໜ່ວຍຖານ. ແຈ້ງເຕືອນຝ່າຍຈັດຊື້ */
export async function createPurchaseRequest(input: z.input<typeof requestSchema>): Promise<ActionResult & { code?: string }> {
  const session = await requireAnyApp(["warehouse", "EDIT"], ["purchasing", "EDIT"]);
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  let code = "";
  await prisma.$transaction(async (tx) => {
    code = await nextCode(tx, "PR");
    const pr = await tx.purchaseRequest.create({
      data: {
        code,
        requestedById: session.user.id,
        note: parsed.data.note || null,
        items: {
          create: parsed.data.items.map((i) => ({
            productId: i.productId,
            qtyBase: new Prisma.Decimal(i.qtyBase.toFixed(4)),
            note: i.note || null,
          })),
        },
      },
    });
    await audit(tx, { userId: session.user.id, action: "purchaseRequest.create", refType: "purchaseRequest", refId: pr.id, detail: { code } });
    await notify(tx, { app: "purchasing", level: "EDIT", type: "pr.new", subject: code, link: "/purchasing/requests" });
  });
  revalidate();
  return { ok: true, code };
}

export async function rejectPurchaseRequest(id: string): Promise<ActionResult> {
  const session = await requireApp("purchasing", "MANAGE");
  const pr = await prisma.purchaseRequest.findUnique({ where: { id } });
  if (!pr || pr.status !== "OPEN") return { ok: false, error: "ໃບຂໍຊື້ນີ້ດຳເນີນການແລ້ວ" };
  await prisma.$transaction(async (tx) => {
    await tx.purchaseRequest.update({ where: { id }, data: { status: "REJECTED" } });
    await audit(tx, { userId: session.user.id, action: "purchaseRequest.reject", refType: "purchaseRequest", refId: id, detail: { code: pr.code } });
  });
  revalidate();
  return { ok: true };
}

const toPoSchema = z.object({
  requestId: z.string().min(1),
  supplierId: z.string().min(1),
  expectedAt: z.string().trim().optional(),
  items: z
    .array(z.object({ productId: z.string().min(1), qty: z.coerce.number().positive(), unitCost: z.coerce.number().min(0) }))
    .min(1),
});

/** ຝ່າຍຈັດຊື້ເລືອກຜູ້ສະໜອງ + ລາຄາ → ສ້າງ PO (ລໍຖ້າອະນຸມັດ) ຈາກໃບຂໍຊື້ (ຫົວໜ່ວຍຖານ) */
export async function createPurchaseFromRequest(input: z.input<typeof toPoSchema>): Promise<ActionResult & { code?: string }> {
  const session = await requireApp("purchasing", "EDIT");
  const parsed = toPoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { requestId, supplierId, expectedAt, items } = parsed.data;
  const pr = await prisma.purchaseRequest.findUnique({ where: { id: requestId } });
  if (!pr || pr.status !== "OPEN") return { ok: false, error: "ໃບຂໍຊື້ນີ້ດຳເນີນການແລ້ວ" };
  const built = await buildPurchaseRows(items.map((i) => ({ productId: i.productId, qty: i.qty, unitCost: i.unitCost })));
  if (!built.ok) return built;
  const due = expectedAt ? new Date(expectedAt) : null;
  let code = "";
  await prisma.$transaction(async (tx) => {
    const po = await createPurchaseOrder(tx, {
      userId: session.user.id,
      supplierId,
      rows: built.rows,
      expectedAt: due && !Number.isNaN(due.getTime()) ? due : null,
      requestId,
      note: pr.note ?? undefined,
    });
    code = po.code;
    await tx.purchaseRequest.update({ where: { id: requestId }, data: { status: "ORDERED" } });
    await audit(tx, { userId: session.user.id, action: "purchase.create", refType: "purchase", refId: po.id, detail: { code: po.code, request: pr.code } });
  });
  revalidate();
  return { ok: true, code };
}
