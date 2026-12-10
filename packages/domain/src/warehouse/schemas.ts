import { z } from "zod";

// Schema ຂອງ input ແອັບສາງ — api ໃຊ້ກວດ, web ໃຊ້ type

export const adjustSchema = z.object({
  productId: z.string().min(1),
  actualQty: z.coerce.number().min(0), // ຈຳນວນນັບຈິງ (ຫົວໜ່ວຍຖານ)
  note: z.string().trim().optional(),
});

export type AdjustInput = {
  productId: string;
  actualQty: number | string;
  note?: string;
};

export const startCountSchema = z.object({
  note: z.string().trim().max(200).optional(),
  categoryId: z.string().optional(),
});
export type StartCountInput = z.input<typeof startCountSchema>;

export const saveCountSchema = z.object({
  entries: z.array(z.object({ itemId: z.string().min(1), countedQty: z.coerce.number().min(0).nullable() })),
});
export type SaveCountInput = { countId: string } & z.input<typeof saveCountSchema>;
