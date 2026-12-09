import type { Db } from "../db";
import { dateOnly } from "./payroll";

// read model ຂອງແອັບ HR — api ເອີ້ນ, web ໃຊ້ type

export async function listEmployees(db: Db, withSalary: boolean) {
  const rows = await db.employee.findMany({
    include: { department: { select: { id: true, name: true } }, user: { select: { id: true, isActive: true } } },
    orderBy: [{ status: "asc" }, { code: "asc" }],
  });
  return rows.map((e) => ({
    id: e.id,
    code: e.code,
    name: e.name,
    departmentId: e.departmentId,
    department: e.department?.name ?? null,
    position: e.position,
    phone: e.phone,
    status: e.status,
    startDate: e.startDate?.toISOString().slice(0, 10) ?? null,
    // ເງິນເດືອນ: ສົ່ງໄປ client ສະເພາະຜູ້ມີສິດ MANAGE
    baseSalary: withSalary ? Number(e.baseSalary) : null,
    hasLogin: !!e.user,
  }));
}

export async function listDepartments(db: Db) {
  const rows = await db.department.findMany({ include: { _count: { select: { employees: true } } }, orderBy: { name: "asc" } });
  return rows.map((d) => ({ id: d.id, name: d.name, count: d._count.employees }));
}

/** ລົງເວລາຂອງຕົນເອງມື້ນີ້ */
export async function myAttendanceToday(db: Db, employeeId: string | null) {
  if (!employeeId) return null;
  const row = await db.attendance.findUnique({ where: { employeeId_date: { employeeId, date: dateOnly() } } });
  return row ? { checkIn: row.checkIn.toISOString(), checkOut: row.checkOut?.toISOString() ?? null } : { checkIn: null, checkOut: null };
}

/** ຕາຕະລາງລົງເວລາຂອງເດືອນ: ແຖວ = ພະນັກງານ, ລວມມື້ ແລະຊົ່ວໂມງ */
export async function attendanceMonth(db: Db, year: number, month: number, employeeId?: string) {
  const from = new Date(Date.UTC(year, month - 1, 1));
  const to = new Date(Date.UTC(year, month, 1));
  const rows = await db.attendance.findMany({
    where: { date: { gte: from, lt: to }, ...(employeeId ? { employeeId } : {}) },
    include: { employee: { select: { code: true, name: true } } },
    orderBy: [{ date: "desc" }, { checkIn: "asc" }],
  });
  const summary = new Map<string, { code: string; name: string; days: number; hours: number }>();
  for (const r of rows) {
    const s = summary.get(r.employeeId) ?? { code: r.employee.code, name: r.employee.name, days: 0, hours: 0 };
    s.days++;
    if (r.checkOut) s.hours += (r.checkOut.getTime() - r.checkIn.getTime()) / 3_600_000;
    summary.set(r.employeeId, s);
  }
  return {
    rows: rows.map((r) => ({
      id: r.id,
      date: r.date.toISOString().slice(0, 10),
      code: r.employee.code,
      name: r.employee.name,
      checkIn: r.checkIn.toISOString(),
      checkOut: r.checkOut?.toISOString() ?? null,
    })),
    summary: [...summary.values()].map((s) => ({ ...s, hours: Math.round(s.hours * 10) / 10 })).sort((a, b) => a.code.localeCompare(b.code)),
  };
}

export async function listLeave(db: Db, employeeId?: string) {
  const rows = await db.leaveRequest.findMany({
    where: employeeId ? { employeeId } : {},
    include: { employee: { select: { code: true, name: true } } },
    orderBy: [{ status: "asc" }, { startDate: "desc" }],
    take: 200,
  });
  return rows.map((l) => ({
    id: l.id,
    code: l.employee.code,
    name: l.employee.name,
    type: l.type,
    startDate: l.startDate.toISOString().slice(0, 10),
    endDate: l.endDate.toISOString().slice(0, 10),
    days: Number(l.days),
    reason: l.reason,
    status: l.status,
  }));
}

export async function listPayrollRuns(db: Db) {
  const runs = await db.payrollRun.findMany({
    include: { payslips: { include: { employee: { select: { code: true, name: true } } }, orderBy: { employee: { code: "asc" } } } },
    orderBy: [{ year: "desc" }, { month: "desc" }],
    take: 24,
  });
  return runs.map((r) => ({
    id: r.id,
    code: r.code,
    year: r.year,
    month: r.month,
    status: r.status,
    method: r.method,
    total: Math.round(r.payslips.reduce((s, p) => s + Number(p.net), 0) * 100) / 100,
    payslips: r.payslips.map((p) => ({
      id: p.id,
      code: p.employee.code,
      name: p.employee.name,
      base: Number(p.base),
      unpaidDays: Number(p.unpaidDays),
      additions: Number(p.additions),
      deductions: Number(p.deductions),
      net: Number(p.net),
      note: p.note,
    })),
  }));
}

/** ຄຳຂໍລາພັກທີ່ລໍຖ້າ (badge launcher) */
export function pendingLeaveCount(db: Db) {
  return db.leaveRequest.count({ where: { status: "PENDING" } });
}

export type EmployeeView = Awaited<ReturnType<typeof listEmployees>>[number];
export type DepartmentView = Awaited<ReturnType<typeof listDepartments>>[number];
export type AttendanceToday = Awaited<ReturnType<typeof myAttendanceToday>>;
export type AttendanceMonth = Awaited<ReturnType<typeof attendanceMonth>>;
export type LeaveView = Awaited<ReturnType<typeof listLeave>>[number];
export type PayrollRunView = Awaited<ReturnType<typeof listPayrollRuns>>[number];
