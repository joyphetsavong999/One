"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";

const customerSchema = z.object({
  name: z.string().trim().min(1),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  taxId: z.string().trim().optional(),
  creditLimit: z.coerce.number().min(0).default(0),
  priceTier: z
    .enum(["RETAIL", "WHOLESALE_CASH", "WHOLESALE_CREDIT", "PROJECT"])
    .default("RETAIL"),
  note: z.string().trim().optional(),
});

export async function saveCustomer(input: {
  id?: string;
  name: string;
  phone?: string;
  address?: string;
  taxId?: string;
  creditLimit?: number | string;
  priceTier?: string;
  note?: string;
}): Promise<ActionResult> {
  await requireApp("master", "EDIT");
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const data = {
    ...parsed.data,
    phone: parsed.data.phone || null,
    address: parsed.data.address || null,
    taxId: parsed.data.taxId || null,
    note: parsed.data.note || null,
  };
  if (input.id) {
    await prisma.customer.update({ where: { id: input.id }, data });
  } else {
    await prisma.customer.create({ data });
  }
  revalidatePath("/master/customers");
  return { ok: true };
}

export async function deleteCustomer(id: string): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  const saleCount = await prisma.sale.count({ where: { customerId: id } });
  if (saleCount > 0) {
    // มีประวัติขาย — ปิดใช้งานแทนลบ
    await prisma.customer.update({ where: { id }, data: { isActive: false } });
  } else {
    await prisma.customer.delete({ where: { id } });
  }
  revalidatePath("/master/customers");
  return { ok: true };
}
