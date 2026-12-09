import { z } from "zod";
import type { Db } from "../db";

// ບິນທີ່ພັກໄວ້ໃນ POS: ກະຕ່າທີ່ບັນທຶກໄວ້ໃຫ້ແຄຊເຊຍຄົນໃດກໍເອີ້ນຄືນໄດ້
// ບໍ່ຈອງສະຕັອກ · ບໍ່ລົງບັນຊີ — ທຸກຢ່າງຖືກກວດຕອນຂາຍຈິງ (recordSale)

/** ສູງສຸດທີ່ພັກໄວ້ພ້ອມກັນ (ທັງຮ້ານ) */
export const MAX_HELD_BILLS = 50;
export const MAX_HELD_LINES = 200;

/** ຕົວເລກໃນກະຕ່າເກັບເປັນ string (ຄືກັບ state ຂອງ POS) ເພື່ອໃຫ້ເອີ້ນຄືນໄດ້ຄ່າເດີມທຸກຕົວອັກສອນ */
const numStr = (min: "zero" | "positive") =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => v !== "" && Number.isFinite(Number(v)) && (min === "zero" ? Number(v) >= 0 : Number(v) > 0));
const optNumStr = z
  .union([z.string(), z.number()])
  .optional()
  .transform((v) => (v === undefined ? "" : String(v).trim()))
  .refine((v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= 0));
const text = (max: number) => z.string().trim().max(max).optional().default("");

export const heldLineSchema = z.object({
  productId: z.string().min(1),
  unitId: z.string().min(1),
  qty: numStr("positive"),
  unitPrice: numStr("zero"),
  extraQty: optNumStr, // ເສັ້ນເສດ (ຫົວໜ່ວຍຖານ) ເມື່ອຂາຍເປັນມັດ
  weightActual: optNumStr, // ນ້ຳໜັກຊັ່ງຈິງ
});

export const heldPayloadSchema = z.object({
  lines: z.array(heldLineSchema).min(1).max(MAX_HELD_LINES),
  customerId: z.string().min(1).nullable().default(null), // null = ລູກຄ້າທົ່ວໄປ
  customerName: text(200), // ຊື່ລູກຄ້າທົ່ວໄປທີ່ພິມເອງ
  discount: optNumStr,
  shipAddress: text(300),
  shipPhone: text(50),
  transport: text(200),
  vehicleNo: text(50),
  deliveryDate: text(30),
  quoteId: z.string().min(1).nullable().default(null), // ກະຕ່າທີ່ມາຈາກໃບສະເໜີລາຄາ
});

export const holdBillSchema = z.object({
  label: z.string().trim().max(60).optional(),
  customerName: z.string().trim().max(120).optional(), // ຊື່ທີ່ສະແດງໃນລາຍການ (ລູກຄ້າໃນລະບົບ ຫຼືພິມເອງ)
  total: z.coerce.number().min(0).max(1e13),
  payload: heldPayloadSchema,
});

export type HeldLine = z.output<typeof heldLineSchema>;
export type HeldPayload = z.output<typeof heldPayloadSchema>;
/** ສິ່ງທີ່ web ສົ່ງມາຕອນພັກບິນ */
export type HoldBillInput = z.input<typeof holdBillSchema>;
export type HoldResult = { ok: true; id: string } | { ok: false; error: string };
export type ResumeResult = { ok: true; payload: HeldPayload } | { ok: false; error: string };

/** ລາຍການບິນທີ່ພັກ (ບໍ່ສົ່ງ payload — ໂຫຼດຕອນເອີ້ນຄືນເທົ່ານັ້ນ) */
export function listHeldBills(db: Db) {
  return db.heldBill.findMany({
    select: {
      id: true,
      label: true,
      customerName: true,
      itemCount: true,
      total: true,
      createdAt: true,
      userId: true,
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: MAX_HELD_BILLS,
  });
}

/** ຈຳນວນບິນທີ່ພັກ: ທັງຮ້ານ (ປຸ່ມໃນ POS) ຫຼືຂອງຜູ້ໃຊ້ຄົນໜຶ່ງ (ເຕືອນຕອນປິດກະ) */
export function countHeldBills(db: Db, userId?: string) {
  return db.heldBill.count({ where: userId ? { userId } : {} });
}

export type HeldBillRows = Awaited<ReturnType<typeof listHeldBills>>;
