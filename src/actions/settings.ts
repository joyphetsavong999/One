"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, type ActionResult } from "@/lib/guard";

const settingsSchema = z.object({
  shop_name: z.string().trim().min(1),
  shop_address: z.string().trim(),
  shop_phone: z.string().trim(),
  rate_THB: z.coerce.number().min(0),
  rate_USD: z.coerce.number().min(0),
  bank_info: z.string().trim(),
  doc_remark: z.string().trim(),
});

export type SettingsInput = {
  shop_name: string;
  shop_address: string;
  shop_phone: string;
  rate_THB: string | number;
  rate_USD: string | number;
  bank_info: string;
  doc_remark: string;
};

export async function saveSettings(input: SettingsInput): Promise<ActionResult> {
  await requireRole("OWNER", "ADMIN");
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };

  const entries = Object.entries(parsed.data).map(([key, value]) => ({
    key,
    value: String(value),
  }));
  await prisma.$transaction(
    entries.map((e) =>
      prisma.setting.upsert({
        where: { key: e.key },
        update: { value: e.value },
        create: e,
      })
    )
  );
  revalidatePath("/settings");
  revalidatePath("/pos");
  return { ok: true };
}
