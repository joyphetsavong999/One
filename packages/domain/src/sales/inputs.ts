import { z } from "zod";

// Schema ຂອງ input ການຂາຍ (ຫຼັງຂາຍ: ຈັດສົ່ງ, ຄືນ, ຮັບຊຳລະ, ເອກະສານພິມ) + ກະເງິນ — api ໃຊ້ກວດ, web ໃຊ້ type

export const RETURN_REASONS = ["DEFECT", "WRONG_ITEM", "CHANGE_MIND", "OTHER"] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];

export const returnSchema = z
  .object({
    saleId: z.string().min(1),
    reason: z.enum(RETURN_REASONS),
    note: z.string().trim().max(300).optional(),
    /** ວິທີຄືນເງິນ (ໃຊ້ເມື່ອມີເງິນຄືນ) */
    refundMethod: z.enum(["CASH", "TRANSFER"]).default("CASH"),
    items: z
      .array(
        z.object({
          saleItemId: z.string().min(1),
          qty: z.coerce.number().positive(),
          /** false = ຂອງເສຍ ບໍ່ກັບເຂົ້າສະຕັອກ */
          restock: z.boolean().default(true),
        })
      )
      .min(1),
  })
  // ເຫດຜົນ "ອື່ນໆ" ຕ້ອງບອກວ່າຍ້ອນຫຍັງ
  .refine((v) => v.reason !== "OTHER" || !!v.note, { path: ["note"] });

export type ReturnInput = {
  saleId: string;
  reason: ReturnReason;
  note?: string;
  refundMethod?: "CASH" | "TRANSFER";
  items: { saleItemId: string; qty: number | string; restock?: boolean }[];
};

export type ReturnResult = { ok: true; code: string; refundLak: number } | { ok: false; error: string };

/** ຍົກເລີກບິນ: ເຫດຜົນບັງຄັບ. ມີເງິນຈ່າຍແລ້ວ → ຄືນທັງໝົດດ້ວຍວິທີທີ່ເລືອກ (ເງິນສົດຕ້ອງມີກະ) */
export const cancelSchema = z.object({
  saleId: z.string().min(1),
  reason: z.string().trim().min(1).max(300),
  refundMethod: z.enum(["CASH", "TRANSFER"]).default("CASH"),
});

export type CancelSaleInput = { saleId: string; reason: string; refundMethod?: "CASH" | "TRANSFER" };
export type CancelResult = { ok: true; refundLak: number } | { ok: false; error: string };

export const paymentSchema = z.object({
  saleId: z.string().min(1),
  method: z.enum(["CASH", "TRANSFER", "OTHER"]),
  currency: z.enum(["LAK", "THB", "USD"]).default("LAK"),
  amountReceived: z.coerce.number().positive(), // ຕາມສະກຸນທີ່ຮັບ
  note: z.string().trim().optional(),
});

export type PaymentInput = {
  saleId: string;
  method: "CASH" | "TRANSFER" | "OTHER";
  currency?: "LAK" | "THB" | "USD";
  amountReceived: number | string;
  note?: string;
};

export type PaymentResult = { ok: true; changeLak: number } | { ok: false; error: string };

export const MAX_PRINTED_HTML_BYTES = 3_000_000; // ~3MB HTML ກ່ອນ gzip (ກັນ abuse)

export const printedDocSchema = z.object({
  kind: z.enum(["SALE", "QUOTE"]),
  id: z.string().min(1),
  docType: z.string().min(1),
  variant: z.string().default(""),
  html: z.string().min(1),
});

export type SavePrintedDocInput = z.infer<typeof printedDocSchema>;
