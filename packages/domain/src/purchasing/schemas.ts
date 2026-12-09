import { z } from "zod";

// Schema ຂອງ input ແອັບຈັດຊື້ — api ໃຊ້ກວດ, web ໃຊ້ type (z.input)

export const purchaseSchema = z.object({
  supplierId: z.string().min(1),
  supplierInvoiceNo: z.string().trim().optional(),
  note: z.string().trim().optional(),
  expectedAt: z.string().trim().optional(), // YYYY-MM-DD ກຳນົດຮັບເຄື່ອງ
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        unitId: z.string().min(1),
        qty: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0),
      })
    )
    .min(1),
});

export const receiveSchema = z.object({
  lines: z.array(z.object({ itemId: z.string().min(1), qty: z.coerce.number().min(0) })).min(1),
  supplierInvoiceNo: z.string().trim().optional(),
});

export const requestSchema = z.object({
  note: z.string().trim().max(300).optional(),
  items: z
    .array(z.object({ productId: z.string().min(1), qtyBase: z.coerce.number().positive(), note: z.string().trim().max(200).optional() }))
    .min(1),
});

export const toPoSchema = z.object({
  supplierId: z.string().min(1),
  expectedAt: z.string().trim().optional(),
  items: z
    .array(z.object({ productId: z.string().min(1), qty: z.coerce.number().positive(), unitCost: z.coerce.number().min(0) }))
    .min(1),
});

export const supplierSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  note: z.string().trim().optional(),
});

export const ATTACH_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
/** 2MB (ຮູບຖືກຍ່ໍຝັ່ງ browser ແລ້ວ) */
export const ATTACH_MAX_BYTES = 2 * 1024 * 1024;

export type PurchaseInput = z.input<typeof purchaseSchema>;
export type ReceiveInput = z.input<typeof receiveSchema>;
export type RequestInput = z.input<typeof requestSchema>;
export type ToPoInput = z.input<typeof toPoSchema>;
export type SupplierInput = z.input<typeof supplierSchema>;
