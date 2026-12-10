import { z } from "zod";
import { APP_KEYS } from "../apps";
import { PERMISSIONS } from "./permissions";

// Schema ຂອງ input ແອັບຈັດການສິດ — api ໃຊ້ກວດ, web ໃຊ້ type (z.input)

const LEVEL = z.enum(["VIEW", "EDIT", "MANAGE"]);

export const userSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1),
  password: z.string().min(6).optional().or(z.literal("")),
  isOwner: z.boolean(),
  isActive: z.boolean(),
  roleIds: z.array(z.string()),
});

export const passwordSchema = z.object({ password: z.string().min(6) });

export const roleSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(60),
  note: z.string().trim().max(200).optional(),
  apps: z.array(z.object({ app: z.enum(APP_KEYS), level: LEVEL })),
  permissions: z.array(z.enum(PERMISSIONS)),
});

export const userAccessSchema = z.object({
  // null = ບໍ່ມີສິດລາຍຄົນ (ໃຊ້ຕາມກຸ່ມ)
  apps: z.array(z.object({ app: z.enum(APP_KEYS), level: LEVEL.nullable() })),
  // null = ຕາມກຸ່ມ · true = ໃຫ້ · false = ຖອນ
  permissions: z.array(z.object({ permission: z.enum(PERMISSIONS), allow: z.boolean().nullable() })),
});

export type UserInput = z.input<typeof userSchema>;
export type RoleInput = z.input<typeof roleSchema>;
export type UserAccessInput = z.input<typeof userAccessSchema>;
