import { z } from "zod";

// Schema ຂອງ input ແອັບບັນຊີ — api ໃຊ້ກວດ, web ໃຊ້ type (z.input)

export const expenseSchema = z.object({
  id: z.string().optional(),
  date: z.string().min(1), // yyyy-MM-dd
  accountId: z.string().min(1),
  method: z.enum(["CASH", "TRANSFER"]).default("CASH"),
  amount: z.coerce.number().positive(),
  note: z.string().trim().optional(),
});

export const supplierPaySchema = z.object({
  supplierId: z.string().min(1),
  purchaseId: z.string().optional(),
  method: z.enum(["CASH", "TRANSFER"]),
  amount: z.coerce.number().positive(),
  note: z.string().trim().max(200).optional(),
});

export const manualEntrySchema = z.object({
  date: z.string().min(1),
  memo: z.string().trim().min(1).max(300),
  lines: z
    .array(
      z.object({
        accountId: z.string().min(1),
        debit: z.coerce.number().min(0),
        credit: z.coerce.number().min(0),
        note: z.string().trim().max(200).optional(),
      })
    )
    .min(2),
});

export const openingSchema = z.object({
  date: z.string().min(1),
  cash: z.coerce.number().min(0),
  bank: z.coerce.number().min(0),
  ap: z.coerce.number().min(0),
});

export const fiscalPeriodSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});

export const accountSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().regex(/^\d{3,6}$/),
  name: z.string().trim().min(1).max(100),
  type: z.enum(["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]),
  parentId: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

export type ExpenseInput = z.input<typeof expenseSchema>;
export type SupplierPayInput = z.input<typeof supplierPaySchema>;
export type ManualEntryInput = z.input<typeof manualEntrySchema>;
export type OpeningInput = z.input<typeof openingSchema>;
export type FiscalPeriodInput = z.input<typeof fiscalPeriodSchema>;
export type AccountInput = z.input<typeof accountSchema>;
