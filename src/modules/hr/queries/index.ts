import "server-only";
import { apiGet } from "@/core/api-client";
import type {
  AttendanceMonth,
  AttendanceToday,
  DepartmentView,
  EmployeeView,
  LeaveView,
  PayrollRunView,
} from "@one/domain/hr/queries";

// ອ່ານຂໍ້ມູນແອັບ HR ຈາກ api (NestJS) — api ຕັດສິນເອງວ່າຜູ້ໃຊ້ເຫັນຫຍັງໄດ້ (ເງິນເດືອນ, ຂໍ້ມູນຄົນອື່ນ)
export type { AttendanceMonth, AttendanceToday, DepartmentView, EmployeeView, LeaveView, PayrollRunView };

/** ເງິນເດືອນ (baseSalary) ເປັນ null ຖ້າບໍ່ມີສິດ MANAGE */
export const listEmployees = () => apiGet<EmployeeView[]>("/hr/employees");
export const listDepartments = () => apiGet<DepartmentView[]>("/hr/departments");
/** ລົງເວລາມື້ນີ້ຂອງຕົນເອງ + ຕາຕະລາງເດືອນ (MANAGE ເຫັນທຸກຄົນ) */
export const attendancePage = (month?: string) =>
  apiGet<{ month: string; today: AttendanceToday } & AttendanceMonth>(
    `/hr/attendance${month ? `?month=${encodeURIComponent(month)}` : ""}`
  );
/** ລາພັກຂອງຕົນເອງ + ທັງໝົດ (null ຖ້າບໍ່ມີສິດ MANAGE) */
export const leavePage = () => apiGet<{ linked: boolean; mine: LeaveView[]; all: LeaveView[] | null }>("/hr/leave");
export const listPayrollRuns = () => apiGet<PayrollRunView[]>("/hr/payroll");
export const pendingLeaveCount = async () => (await apiGet<{ count: number }>("/hr/leave/pending-count")).count;
