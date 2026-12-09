"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/core/db/prisma";
import { audit } from "@/core/audit";
import { notify, notifyUser } from "@/core/notify";
import { requireApp, requireLogin, type ActionResult } from "@/core/access/guard";
import { workingDays } from "@/modules/hr/lib/payroll";

const leaveSchema = z.object({
  type: z.enum(["ANNUAL", "SICK", "PERSONAL", "UNPAID"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().max(300).optional(),
});

/** ຂໍລາພັກ (ຕົນເອງ) → ແຈ້ງເຕືອນຜູ້ມີສິດ MANAGE ໃນ HR */
export async function requestLeave(input: z.input<typeof leaveSchema>): Promise<ActionResult> {
  const session = await requireLogin();
  const parsed = leaveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, include: { employee: true } });
  if (!user?.employee) return { ok: false, error: "ບັນຊີນີ້ບໍ່ໄດ້ຜູກກັບພະນັກງານ" };
  const start = new Date(`${parsed.data.startDate}T00:00:00Z`);
  const end = new Date(`${parsed.data.endDate}T00:00:00Z`);
  const days = workingDays(start, end);
  if (days <= 0) return { ok: false, error: "ວັນທີບໍ່ຖືກຕ້ອງ (ຕ້ອງມີມື້ເຮັດວຽກຢ່າງໜ້ອຍ 1 ມື້)" };
  const employee = user.employee;
  await prisma.$transaction(async (tx) => {
    const leave = await tx.leaveRequest.create({
      data: { employeeId: employee.id, type: parsed.data.type, startDate: start, endDate: end, days: new Prisma.Decimal(days), reason: parsed.data.reason || null },
    });
    await notify(tx, { app: "hr", level: "MANAGE", type: "leave.request", subject: `${employee.name} (${employee.code})`, link: "/hr/leave" });
    await audit(tx, { userId: session.user.id, action: "hr.leave.request", refType: "leave", refId: leave.id, detail: { ...parsed.data, days } });
  });
  revalidatePath("/hr", "layout");
  return { ok: true };
}

/** ອະນຸມັດ / ບໍ່ອະນຸມັດ (MANAGE) → ແຈ້ງເຕືອນຜູ້ຂໍ */
export async function decideLeave(input: { id: string; approve: boolean }): Promise<ActionResult> {
  const session = await requireApp("hr", "MANAGE");
  const leave = await prisma.leaveRequest.findUnique({ where: { id: input.id }, include: { employee: { include: { user: true } } } });
  if (!leave || leave.status !== "PENDING") return { ok: false, error: "ຄຳຂໍນີ້ພິຈາລະນາແລ້ວ" };
  await prisma.$transaction(async (tx) => {
    await tx.leaveRequest.update({
      where: { id: leave.id },
      data: { status: input.approve ? "APPROVED" : "REJECTED", decidedById: session.user.id, decidedAt: new Date() },
    });
    if (leave.employee.user) {
      await notifyUser(tx, {
        userId: leave.employee.user.id,
        app: "hr",
        type: "leave.decided",
        subject: `${leave.startDate.toISOString().slice(0, 10)} – ${leave.endDate.toISOString().slice(0, 10)}`,
        link: "/hr/leave",
      });
    }
    await audit(tx, { userId: session.user.id, action: input.approve ? "hr.leave.approve" : "hr.leave.reject", refType: "leave", refId: leave.id, detail: { employee: leave.employee.code } });
  });
  revalidatePath("/hr", "layout");
  return { ok: true };
}
