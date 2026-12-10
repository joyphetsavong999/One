import { z } from "zod";

// Schema ຂອງ input ແອັບ HR — api ໃຊ້ກວດ, web ໃຊ້ type (z.input)

export const employeeSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(100),
  departmentId: z.string().nullable().optional(),
  position: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  startDate: z.string().optional(),
  baseSalary: z.coerce.number().min(0).max(1e12).default(0),
  status: z.enum(["ACTIVE", "RESIGNED"]).default("ACTIVE"),
});

export const departmentSchema = z.object({ id: z.string().optional(), name: z.string().trim().min(1).max(100) });

export const leaveSchema = z.object({
  type: z.enum(["ANNUAL", "SICK", "PERSONAL", "UNPAID"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().max(300).optional(),
});

export const decideLeaveSchema = z.object({ approve: z.boolean() });

export const periodSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});

export const payslipSchema = z.object({
  additions: z.coerce.number().min(0),
  deductions: z.coerce.number().min(0),
  note: z.string().trim().max(200).optional(),
});

export const payRunSchema = z.object({ method: z.enum(["CASH", "TRANSFER"]) });

export type EmployeeInput = z.input<typeof employeeSchema>;
export type DepartmentInput = z.input<typeof departmentSchema>;
export type LeaveInput = z.input<typeof leaveSchema>;
export type PeriodInput = z.input<typeof periodSchema>;
export type PayslipInput = z.input<typeof payslipSchema>;
