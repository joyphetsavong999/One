import { Injectable } from "@nestjs/common";
import type { ActionResult } from "@one/domain/result";
import { dateOnly } from "@one/domain/hr/payroll";
import { PrismaService } from "../core/prisma.service";
import type { ApiUser } from "../core/auth/session.guard";

/** ລົງເວລາເຂົ້າ-ອອກ (ຂອງຕົນເອງ, ມື້ລະ 1 ຄັ້ງ) */
@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  async checkIn(user: ApiUser): Promise<ActionResult> {
    if (!user.employeeId) return { ok: false, error: "ບັນຊີນີ້ບໍ່ໄດ້ຜູກກັບພະນັກງານ" };
    try {
      await this.prisma.attendance.create({ data: { employeeId: user.employeeId, date: dateOnly(), checkIn: new Date() } });
    } catch {
      return { ok: false, error: "ມື້ນີ້ລົງເວລາເຂົ້າແລ້ວ" };
    }
    return { ok: true };
  }

  async checkOut(user: ApiUser): Promise<ActionResult> {
    if (!user.employeeId) return { ok: false, error: "ບັນຊີນີ້ບໍ່ໄດ້ຜູກກັບພະນັກງານ" };
    const res = await this.prisma.attendance.updateMany({
      where: { employeeId: user.employeeId, date: dateOnly(), checkOut: null },
      data: { checkOut: new Date() },
    });
    if (res.count === 0) return { ok: false, error: "ຍັງບໍ່ໄດ້ລົງເວລາເຂົ້າ ຫຼືລົງເວລາອອກແລ້ວ" };
    return { ok: true };
  }
}
