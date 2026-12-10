import { z } from "zod";
import { paymentLineSchema } from "../sales/schema";

// Schema ຂອງ input ແອັບຂາຍສົ່ງ — api ໃຊ້ກວດ, web ໃຊ້ type

const itemSchema = z.object({
  productId: z.string().min(1),
  unitId: z.string().min(1),
  qty: z.coerce.number().positive(),
  unitPrice: z.coerce.number().min(0),
});

export const quoteSchema = z.object({
  customerId: z.string().nullable().optional(),
  customerName: z.string().trim().optional(),
  customerPhone: z.string().trim().optional(),
  customerAddress: z.string().trim().optional(),
  shipAddress: z.string().trim().optional(),
  shipPhone: z.string().trim().optional(),
  transport: z.string().trim().optional(),
  discount: z.coerce.number().min(0).default(0),
  note: z.string().trim().optional(),
  items: z.array(itemSchema).min(1),
});

export type QuoteInput = {
  customerId?: string | null;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  shipAddress?: string;
  shipPhone?: string;
  transport?: string;
  discount?: number | string;
  note?: string;
  items: {
    productId: string;
    unitId: string;
    qty: number | string;
    unitPrice: number | string;
  }[];
};

/** ອອກບິນຈາກໃບສັ່ງຂາຍ (orderId ຢູ່ໃນ path ຂອງ api) */
export const invoiceSchema = z.object({
  lines: z.array(z.object({ itemId: z.string().min(1), qty: z.coerce.number().min(0) })).min(1),
  payments: z.array(paymentLineSchema).max(4).default([]),
  vehicleNo: z.string().trim().optional(),
  deliveryDate: z.string().trim().optional(),
  note: z.string().trim().optional(),
  // ອອກບິນເກີນສະຕັອກພ້ອມຂາຍ — ມີຜົນສະເພາະຂາຍສົ່ງ MANAGE (server ກວດ)
  allowOversell: z.boolean().optional(),
});
export type InvoiceInput = { orderId: string } & z.input<typeof invoiceSchema>;
