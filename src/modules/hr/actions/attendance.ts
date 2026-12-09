"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/core/db/prisma";
import { requireLogin, type ActionResult } from "@/core/access/guard";
import { dateOnly } from "@/modules/hr/lib/payroll";

async function myEmployeeId() {
  const session = await requireLogin();
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { employeeId: true } });
  return user?.employeeId ?? null;
}

/** ລົງເວລາເຂົ້າວຽກ (ຕົນເອງ) — ມື້ລະ 1 ຄັ້ງ */
export async function checkIn(): Promise<ActionResult> {
  const employeeId = await myEmployeeId();
  if (!employeeId) return { ok: false, error: "ບັນຊີນີ້ບໍ່ໄດ້ຜູກກັບພະນັກງານ" };
  try {
    await prisma.attendance.create({ data: { employeeId, date: dateOnly(), checkIn: new Date() } });
  } catch {
    return { ok: false, error: "ມື້ນີ້ລົງເວລາເຂົ້າແລ້ວ" };
  }
  revalidatePath("/hr", "layout");
  return { ok: true };
}

/** ລົງເວລາອອກວຽກ (ຕົນເອງ) */
export async function checkOut(): Promise<ActionResult> {
  const employeeId = await myEmployeeId();
  if (!employeeId) return { ok: false, error: "ບັນຊີນີ້ບໍ່ໄດ້ຜູກກັບພະນັກງານ" };
  const res = await prisma.attendance.updateMany({
    where: { employeeId, date: dateOnly(), checkOut: null },
    data: { checkOut: new Date() },
  });
  if (res.count === 0) return { ok: false, error: "ຍັງບໍ່ໄດ້ລົງເວລາເຂົ້າ ຫຼືລົງເວລາອອກແລ້ວ" };
  revalidatePath("/hr", "layout");
  return { ok: true };
}
