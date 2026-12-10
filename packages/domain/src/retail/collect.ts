import { z } from "zod";

// input ຂອງການຮັບຊຳລະໜີ້ລູກຄ້າໜ້າຮ້ານ (ບິນດຽວ ຫຼືລວມ) — api ກວດ, web ໃຊ້ type

export const collectDebtSchema = z.object({
  method: z.enum(["CASH", "TRANSFER"]),
  currency: z.enum(["LAK", "THB", "USD"]).default("LAK"),
  amountReceived: z.coerce.number().positive().max(1e13), // ຕາມສະກຸນທີ່ຮັບ
  note: z.string().trim().max(300).optional(),
  /** ບໍ່ສົ່ງ = ທຸກບິນທີ່ຄ້າງ (ເກົ່າສຸດກ່ອນ) */
  saleIds: z.array(z.string().min(1)).min(1).max(200).optional(),
});

export type CollectDebtInput = z.input<typeof collectDebtSchema>;
export type CollectDebtResult =
  | { ok: true; allocations: { saleId: string; code: string; amount: number; status: "PAID" | "PARTIAL" }[]; changeLak: number }
  | { ok: false; error: string };
