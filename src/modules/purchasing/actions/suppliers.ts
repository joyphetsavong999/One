"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";

const supplierSchema = z.object({
  name: z.string().trim().min(1),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  note: z.string().trim().optional(),
});

export async function saveSupplier(input: {
  id?: string;
  name: string;
  phone?: string;
  address?: string;
  note?: string;
}): Promise<ActionResult> {
  await requireApp("purchasing", "EDIT");
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const data = {
    ...parsed.data,
    phone: parsed.data.phone || null,
    address: parsed.data.address || null,
    note: parsed.data.note || null,
  };
  if (input.id) {
    await prisma.supplier.update({ where: { id: input.id }, data });
  } else {
    await prisma.supplier.create({ data });
  }
  revalidatePath("/purchasing/suppliers");
  return { ok: true };
}

export async function deleteSupplier(id: string): Promise<ActionResult> {
  await requireApp("purchasing", "MANAGE");
  const purchaseCount = await prisma.purchase.count({
    where: { supplierId: id },
  });
  if (purchaseCount > 0) {
    await prisma.supplier.update({ where: { id }, data: { isActive: false } });
  } else {
    await prisma.supplier.delete({ where: { id } });
  }
  revalidatePath("/purchasing/suppliers");
  return { ok: true };
}
