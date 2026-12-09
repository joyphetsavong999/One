import { z } from "zod";

// Schema ຂອງ input ການຂາຍ (ຫຼັງຂາຍ: ຈັດສົ່ງ, ຄືນ, ຮັບຊຳລະ, ເອກະສານພິມ) + ກະເງິນ — api ໃຊ້ກວດ, web ໃຊ້ type

export const returnSchema = z.object({
  saleId: z.string().min(1),
  items: z
    .array(
      z.object({
        saleItemId: z.string().min(1),
        qty: z.coerce.number().positive(),
      })
    )
    .min(1),
});

export type ReturnInput = {
  saleId: string;
  items: { saleItemId: string; qty: number | string }[];
};

export type ReturnResult = { ok: true; refundLak: number } | { ok: false; error: string };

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
