"use server";

import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { nextEmployeeCode } from "@/core/employee-code";
import { requireApp, type ActionResult } from "@/core/access/guard";

function revalidate() {
  revalidatePath("/hr", "layout");
  revalidatePath("/access", "layout");
}

const employeeSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(100),
  departmentId: z.string().nullable().optional(),
  position: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  startDate: z.string().optional(),
  baseSalary: z.coerce.number().min(0).max(1e12).default(0),
  status: z.enum(["ACTIVE", "RESIGNED"]).default("ACTIVE"),
});

/**
 * ເພີ່ມ / ແກ້ໄຂພະນັກງານ (MANAGE). ພະນັກງານໃໝ່ໄດ້ລະຫັດ E-nnn + ບັນຊີ login ທີ່ຍັງບໍ່ມີລະຫັດຜ່ານທີ່ຮູ້
 * (ເຂົ້າລະບົບບໍ່ໄດ້ຈົນກວ່າເຈົ້າຂອງຮ້ານຕັ້ງລະຫັດຜ່ານໃນແອັບຈັດການສິດ). ລາອອກ → ບັງຄັບອອກຈາກລະບົບທັນທີ
 */
export async function saveEmployee(input: z.input<typeof employeeSchema>): Promise<ActionResult & { code?: string }> {
  const session = await requireApp("hr", "MANAGE");
  const parsed = employeeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const { id, name, departmentId, position, phone, startDate, baseSalary, status } = parsed.data;
  const data = {
    name,
    departmentId: departmentId || null,
    position: position || null,
    phone: phone || null,
    startDate: startDate ? new Date(`${startDate}T00:00:00Z`) : null,
    baseSalary: new Prisma.Decimal(baseSalary.toFixed(2)),
    status,
  };
  let code = "";
  if (id) {
    const before = await prisma.employee.findUnique({ where: { id }, include: { user: true } });
    if (!before) return { ok: false, error: "ບໍ່ພົບພະນັກງານ" };
    if (before.user?.id === session.user.id && status === "RESIGNED") return { ok: false, error: "ຕັ້ງຕົນເອງເປັນລາອອກບໍ່ໄດ້" };
    if (before.user?.role === "OWNER" && status === "RESIGNED") return { ok: false, error: "ເຈົ້າຂອງຮ້ານລາອອກບໍ່ໄດ້ — ປ່ຽນສິດໃນແອັບຈັດການສິດກ່ອນ" };
    code = before.code;
    await prisma.$transaction(async (tx) => {
      await tx.employee.update({ where: { id }, data });
      if (before.user) {
        await tx.user.update({
          where: { id: before.user.id },
          data: { name, ...(before.status !== "RESIGNED" && status === "RESIGNED" ? { tokenVersion: { increment: 1 } } : {}) },
        });
      }
      await audit(tx, { userId: session.user.id, action: "hr.employee.update", refType: "employee", refId: id, detail: { code, name, status } });
    });
  } else {
    // ລະຫັດຜ່ານສຸ່ມທີ່ບໍ່ມີໃຜຮູ້ → ເຂົ້າລະບົບບໍ່ໄດ້ຈົນກວ່າຈະຕັ້ງໃນແອັບຈັດການສິດ
    const passwordHash = await bcrypt.hash(randomBytes(24).toString("hex"), 10);
    try {
      await prisma.$transaction(async (tx) => {
        const codes = await tx.employee.findMany({ select: { code: true } });
        code = nextEmployeeCode(codes.map((c) => c.code));
        const emp = await tx.employee.create({ data: { ...data, code } });
        await tx.user.create({ data: { username: code.toLowerCase(), name, role: "STAFF", passwordHash, employeeId: emp.id } });
        await audit(tx, { userId: session.user.id, action: "hr.employee.create", refType: "employee", refId: emp.id, detail: { code, name } });
      });
    } catch {
      return { ok: false, error: "ບັນທຶກບໍ່ສຳເລັດ" };
    }
  }
  revalidate();
  return { ok: true, code };
}

export async function saveDepartment(input: { id?: string; name: string }): Promise<ActionResult> {
  const session = await requireApp("hr", "MANAGE");
  const parsed = z.object({ id: z.string().optional(), name: z.string().trim().min(1).max(100) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "ກະລຸນາໃສ່ຊື່ພະແນກ" };
  const { id, name } = parsed.data;
  try {
    const d = id ? await prisma.department.update({ where: { id }, data: { name } }) : await prisma.department.create({ data: { name } });
    await audit(prisma, { userId: session.user.id, action: id ? "hr.department.update" : "hr.department.create", refType: "department", refId: d.id, detail: { name } });
  } catch {
    return { ok: false, error: "ຊື່ພະແນກນີ້ມີຢູ່ແລ້ວ" };
  }
  revalidate();
  return { ok: true };
}

export async function deleteDepartment(id: string): Promise<ActionResult> {
  const session = await requireApp("hr", "MANAGE");
  if ((await prisma.employee.count({ where: { departmentId: id } })) > 0) return { ok: false, error: "ຍັງມີພະນັກງານໃນພະແນກນີ້" };
  await prisma.department.delete({ where: { id } });
  await audit(prisma, { userId: session.user.id, action: "hr.department.delete", refType: "department", refId: id });
  revalidate();
  return { ok: true };
}
