import { z } from "zod";

// Schema ຂອງ input ແອັບຂົນສົ່ງ — api ໃຊ້ກວດ, web ໃຊ້ type (z.input)

export const tripSchema = z.object({
  vehicleId: z.string().min(1),
  driverId: z.string().min(1),
  date: z.string().min(1),
  saleIds: z.array(z.string().min(1)).min(1).max(50),
  note: z.string().trim().max(300).optional(),
});

export const failSchema = z.object({ reason: z.string().trim().min(1).max(300) });

export const vehicleSchema = z.object({
  id: z.string().optional(),
  plate: z.string().trim().min(1).max(30),
  name: z.string().trim().min(1).max(100),
  capacityKg: z.union([z.coerce.number().min(0), z.literal("")]).optional(),
  isActive: z.boolean().default(true),
  note: z.string().trim().max(300).optional(),
});

export const costSchema = z.object({
  vehicleId: z.string().min(1),
  tripId: z.string().optional(),
  date: z.string().min(1),
  type: z.enum(["FUEL", "REPAIR", "OTHER"]),
  amount: z.coerce.number().positive().max(1e13),
  method: z.enum(["CASH", "TRANSFER"]),
  note: z.string().trim().max(200).optional(),
});

export type TripInput = z.input<typeof tripSchema>;
export type VehicleInput = z.input<typeof vehicleSchema>;
export type CostInput = z.input<typeof costSchema>;

export const PROOF_MIME = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PROOF = 2 * 1024 * 1024;
