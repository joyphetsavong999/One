"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";

const nameSchema = z.object({ name: z.string().trim().min(1) });

// ── ໝວດສິນຄ້າ ──

export async function saveCategory(input: {
  id?: string;
  name: string;
}): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  const parsed = nameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ກະລຸນາປ້ອນຊື່" };
  try {
    if (input.id) {
      await prisma.category.update({
        where: { id: input.id },
        data: { name: parsed.data.name },
      });
    } else {
      await prisma.category.create({ data: { name: parsed.data.name } });
    }
  } catch {
    return { ok: false, error: "ຊື່ນີ້ມີຢູ່ແລ້ວ" };
  }
  revalidatePath("/master/products");
  return { ok: true };
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  const count = await prisma.product.count({ where: { categoryId: id } });
  if (count > 0)
    return { ok: false, error: "ລຶບບໍ່ໄດ້ — ມີສິນຄ້າໃນໝວດນີ້" };
  await prisma.category.delete({ where: { id } });
  revalidatePath("/master/products");
  return { ok: true };
}

// ── ຫົວໜ່ວຍ ──

export async function saveUnit(input: {
  id?: string;
  name: string;
}): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  const parsed = nameSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ກະລຸນາປ້ອນຊື່" };
  try {
    if (input.id) {
      await prisma.unit.update({
        where: { id: input.id },
        data: { name: parsed.data.name },
      });
    } else {
      await prisma.unit.create({ data: { name: parsed.data.name } });
    }
  } catch {
    return { ok: false, error: "ຊື່ນີ້ມີຢູ່ແລ້ວ" };
  }
  revalidatePath("/master/products");
  return { ok: true };
}

export async function deleteUnit(id: string): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  const [baseCount, unitCount] = await Promise.all([
    prisma.product.count({ where: { baseUnitId: id } }),
    prisma.productUnit.count({ where: { unitId: id } }),
  ]);
  if (baseCount + unitCount > 0)
    return { ok: false, error: "ລຶບບໍ່ໄດ້ — ມີສິນຄ້າໃຊ້ຫົວໜ່ວຍນີ້" };
  await prisma.unit.delete({ where: { id } });
  revalidatePath("/master/products");
  return { ok: true };
}
