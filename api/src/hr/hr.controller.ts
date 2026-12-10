import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { canApp } from "@one/domain/access/permissions";
import {
  attendanceMonth,
  listDepartments,
  listEmployees,
  listLeave,
  listPayrollRuns,
  myAttendanceToday,
  pendingLeaveCount,
} from "@one/domain/hr/queries";
import { PrismaService } from "../core/prisma.service";
import { CurrentUser, RequireApp } from "../core/auth/decorators";
import type { ApiUser } from "../core/auth/session.guard";
import { AttendanceService } from "./attendance.service";
import { EmployeesService } from "./employees.service";
import { LeaveService } from "./leave.service";
import { PayrollService } from "./payroll.service";

const isManager = (u: ApiUser) => canApp(u.access, "hr", "MANAGE");

/** ເດືອນປັດຈຸບັນ (ເວລາທ້ອງຖິ່ນຂອງເຊີບເວີ) ຮູບແບບ yyyy-MM */
function thisMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * ແອັບ HR. ລົງເວລາ ແລະຂໍລາພັກ: ທຸກຄົນທີ່ login ແລະຜູກກັບພະນັກງານ (ຂອງຕົນເອງ).
 * ຂໍ້ມູນຂອງຄົນອື່ນ, ເງິນເດືອນ ແລະການອະນຸມັດ: ສິດ MANAGE — api ຕັດສິນເອງ ບໍ່ອີງໜ້າຈໍ.
 */
@Controller("hr")
export class HrController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly employees: EmployeesService,
    private readonly attendance: AttendanceService,
    private readonly leave: LeaveService,
    private readonly payroll: PayrollService
  ) {}

  // ── ພະນັກງານ + ພະແນກ ──
  /** ເງິນເດືອນສົ່ງອອກສະເພາະຜູ້ມີສິດ MANAGE */
  @Get("employees")
  @RequireApp("hr", "VIEW")
  listEmployees(@CurrentUser() user: ApiUser) {
    return listEmployees(this.prisma, isManager(user));
  }

  @Put("employees")
  @RequireApp("hr", "MANAGE")
  saveEmployee(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.employees.save(user, body);
  }

  @Get("departments")
  @RequireApp("hr", "VIEW")
  listDepartments() {
    return listDepartments(this.prisma);
  }

  @Put("departments")
  @RequireApp("hr", "MANAGE")
  saveDepartment(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.employees.saveDepartment(user, body);
  }

  @Delete("departments/:id")
  @RequireApp("hr", "MANAGE")
  deleteDepartment(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.employees.deleteDepartment(user, id);
  }

  // ── ລົງເວລາ ──
  /** ມື້ນີ້ຂອງຕົນເອງ + ຕາຕະລາງເດືອນ (MANAGE ເຫັນທຸກຄົນ, ຄົນອື່ນເຫັນແຕ່ຂອງຕົນເອງ) */
  @Get("attendance")
  @RequireApp("hr", "VIEW")
  async attendancePage(@CurrentUser() user: ApiUser, @Query("month") month?: string) {
    const ym = /^\d{4}-\d{2}$/.test(month ?? "") ? month! : thisMonth();
    const [today, data] = await Promise.all([
      myAttendanceToday(this.prisma, user.employeeId),
      attendanceMonth(this.prisma, Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), isManager(user) ? undefined : (user.employeeId ?? "-")),
    ]);
    return { month: ym, today, ...data };
  }

  @Post("attendance/check-in")
  @HttpCode(200)
  checkIn(@CurrentUser() user: ApiUser) {
    return this.attendance.checkIn(user);
  }

  @Post("attendance/check-out")
  @HttpCode(200)
  checkOut(@CurrentUser() user: ApiUser) {
    return this.attendance.checkOut(user);
  }

  // ── ລາພັກ ──
  /** ຂອງຕົນເອງ + ທັງໝົດ (ສະເພາະ MANAGE) */
  @Get("leave")
  @RequireApp("hr", "VIEW")
  async leavePage(@CurrentUser() user: ApiUser) {
    const [mine, all] = await Promise.all([
      user.employeeId ? listLeave(this.prisma, user.employeeId) : Promise.resolve([]),
      isManager(user) ? listLeave(this.prisma) : Promise.resolve(null),
    ]);
    return { linked: !!user.employeeId, mine, all };
  }

  @Post("leave")
  @HttpCode(200)
  requestLeave(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.leave.request(user, body);
  }

  @Post("leave/:id/decide")
  @HttpCode(200)
  @RequireApp("hr", "MANAGE")
  decideLeave(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.leave.decide(user, id, body);
  }

  @Get("leave/pending-count")
  @RequireApp("hr", "VIEW")
  async pendingLeave() {
    return { count: await pendingLeaveCount(this.prisma) };
  }

  // ── ເງິນເດືອນ (MANAGE) ──
  @Get("payroll")
  @RequireApp("hr", "MANAGE")
  listPayroll() {
    return listPayrollRuns(this.prisma);
  }

  @Post("payroll")
  @HttpCode(200)
  @RequireApp("hr", "MANAGE")
  createPayroll(@CurrentUser() user: ApiUser, @Body() body: unknown) {
    return this.payroll.create(user, body);
  }

  @Put("payroll/payslips/:id")
  @RequireApp("hr", "MANAGE")
  updatePayslip(@Param("id") id: string, @Body() body: unknown) {
    return this.payroll.updatePayslip(id, body);
  }

  @Post("payroll/:id/approve")
  @HttpCode(200)
  @RequireApp("hr", "MANAGE")
  approvePayroll(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.payroll.approve(user, id);
  }

  @Post("payroll/:id/pay")
  @HttpCode(200)
  @RequireApp("hr", "MANAGE")
  payPayroll(@CurrentUser() user: ApiUser, @Param("id") id: string, @Body() body: unknown) {
    return this.payroll.pay(user, id, body);
  }

  @Delete("payroll/:id")
  @RequireApp("hr", "MANAGE")
  deletePayroll(@CurrentUser() user: ApiUser, @Param("id") id: string) {
    return this.payroll.remove(user, id);
  }
}
