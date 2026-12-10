import { z } from "zod";

// Schema ຂອງ input ແອັບຂໍ້ມູນຮ່ວມ — api ໃຊ້ກວດ, web ໃຊ້ type (z.input)

export const nameSchema = z.object({ id: z.string().optional(), name: z.string().trim().min(1) });

export const customerSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  taxId: z.string().trim().optional(),
  creditLimit: z.coerce.number().min(0).default(0),
  priceTier: z.enum(["RETAIL", "WHOLESALE_CASH", "WHOLESALE_CREDIT", "PROJECT"]).default("RETAIL"),
  note: z.string().trim().optional(),
});

const productUnitSchema = z.object({
  unitId: z.string().min(1),
  factor: z.coerce.number().positive(),
  sellPrice: z.coerce.number().min(0),
  barcode: z.string().trim().optional(),
});

export const productSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().min(1),
  barcode: z.string().trim().optional(),
  name: z.string().trim().min(1),
  size: z.string().trim().optional(),
  description: z.string().trim().optional(),
  categoryId: z.string().min(1),
  baseUnitId: z.string().min(1),
  weightPerUnit: z.coerce.number().min(0).optional(),
  costPrice: z.coerce.number().min(0).default(0),
  sellPrice: z.coerce.number().min(0).default(0),
  minStock: z.coerce.number().min(0).default(0),
  isActive: z.boolean().default(true),
  image: z.string().trim().max(700000).optional(), // data URL (base64, ຫຍໍ້ແລ້ວ)
  units: z.array(productUnitSchema).default([]),
});

export const settingsSchema = z.object({
  shop_name: z.string().trim().min(1),
  shop_address: z.string().trim(),
  shop_phone: z.string().trim(),
  shop_email: z.string().trim(),
  doc_header_top: z.string().trim(),
  doc_addr2: z.string().trim(),
  doc_phone2: z.string().trim(),
  rate_THB: z.coerce.number().min(0),
  rate_USD: z.coerce.number().min(0),
  bank_info: z.string().trim(),
  doc_remark: z.string().trim(),
  doc_header_align: z.enum(["left", "center", "right"]).default("center"),
  doc_title_align: z.enum(["left", "center", "right"]).default("center"),
  doc_logo_pos: z.enum(["left", "right"]).default("left"),
  doc_totals_pos: z.enum(["left", "right"]).default("right"),
  doc_footer_align: z.enum(["left", "center", "right"]).default("left"),
  doc_font: z.enum(["phetsarath", "sans", "looped", "serif", "custom"]).default("phetsarath"),
  doc_font_size: z.enum(["sm", "md", "lg"]).default("md"),
  pos_max_discount_pct: z.coerce.number().min(0).max(100).default(5),
});

/** ໂລໂກ້ / QR: 500KB — ພຽງພໍ ແລະບໍ່ຖ່ວງໜ້າພິມ */
export const IMAGE_MAX_BYTES = 500 * 1024;
export const FONT_MAX_BYTES = 2 * 1024 * 1024;
export const FONT_MIME: Record<string, string> = { ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2" };

export type CustomerInput = z.input<typeof customerSchema>;
/** ຄືກັບ type ເດີມຂອງຟອມ (string ຫຼື number ໃນຊ່ອງຕົວເລກ) */
export type ProductInput = z.input<typeof productSchema>;
export type SettingsInput = { [K in keyof z.input<typeof settingsSchema>]-?: string | number };
