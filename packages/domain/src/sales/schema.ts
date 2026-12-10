import { z } from "zod";

// ຮູບແບບຂໍ້ມູນບິນຂາຍ — ໃຊ້ຮ່ວມລະຫວ່າງ POS (createSale) ແລະ ອອກບິນຈາກໃບສັ່ງຂາຍ

export const itemSchema = z.object({
  productId: z.string().min(1),
  unitId: z.string().min(1),
  qty: z.coerce.number().positive(),
  unitPrice: z.coerce.number().min(0),
  weightActual: z.coerce.number().min(0).optional(), // ນ້ຳໜັກຊັ່ງຈິງ (ບໍ່ໃສ່ = ຄິດເອງ)
});

export const shippingSchema = z.object({
  customerName: z.string().trim().optional(), // ຊື່ລູກຄ້າພິມເອງ (ບໍ່ຢູ່ໃນລະບົບ)
  shipAddress: z.string().trim().optional(),
  shipPhone: z.string().trim().optional(),
  transport: z.string().trim().optional(),
  vehicleNo: z.string().trim().optional(),
  deliveryDate: z.string().trim().optional(), // ວັນນັດສົ່ງ (YYYY-MM-DD ຈາກ input date)
});

// ວັນນັດສົ່ງ: string ຫວ່າງ/ຜິດຮູບແບບ = ບໍ່ນັດ
export function parseDeliveryDate(value?: string): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const paymentLineSchema = z.object({
  method: z.enum(["CASH", "TRANSFER"]),
  currency: z.enum(["LAK", "THB", "USD"]).default("LAK"),
  amountReceived: z.coerce.number().min(0).default(0), // ຕາມສະກຸນທີ່ຮັບ
});

export const saleSchema = shippingSchema.extend({
  customerId: z.string().nullable().optional(),
  quoteId: z.string().optional(), // ຂາຍຈາກໃບສະເໜີລາຄາ
  discount: z.coerce.number().min(0).default(0),
  note: z.string().trim().optional(),
  items: z.array(itemSchema).min(1),
  // ຊຳລະໄດ້ຫຼາຍຊ່ອງທາງໃນບິນດຽວ (ສົດ+ໂອນ) — ຮັບບໍ່ຄົບຍອດ = ຕິດໜີ້
  payments: z.array(paymentLineSchema).max(4).default([]),
  // ຂາຍເກີນສະຕັອກພ້ອມຂາຍ — ມີຜົນສະເພາະຜູ້ມີສິດ MANAGE (server ກວດ)
  allowOversell: z.boolean().optional(),
  // ລາຄາ / ສ່ວນຫຼຸດເກີນທີ່ແຄຊເຊຍໃຫ້ໄດ້ — ມີຜົນສະເພາະຜູ້ຈັດການໜ້າຮ້ານ (server ກວດ)
  allowPriceOverride: z.boolean().optional(),
});

export type SaleShippingInput = {
  customerName?: string;
  shipAddress?: string;
  shipPhone?: string;
  transport?: string;
  vehicleNo?: string;
  deliveryDate?: string;
};

export type SalePaymentLine = {
  method: "CASH" | "TRANSFER";
  currency?: "LAK" | "THB" | "USD";
  amountReceived?: number | string;
};

export type SaleInput = SaleShippingInput & {
  customerId?: string | null;
  quoteId?: string;
  discount?: number | string;
  note?: string;
  items: {
    productId: string;
    unitId: string;
    qty: number | string;
    unitPrice: number | string; // ລາຄາ/ຫົວໜ່ວຍທີ່ເລືອກ (LAK)
    weightActual?: number | string;
  }[];
  payments: SalePaymentLine[];
  allowOversell?: boolean;
  allowPriceOverride?: boolean;
};

export type SaleResult =
  | { ok: true; code: string; changeLak: number }
  | { ok: false; error: string };

export type SaleData = z.infer<typeof saleSchema>;
