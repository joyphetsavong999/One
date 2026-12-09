"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";
import { requireApp, type ActionResult } from "@/core/access/guard";

const settingsSchema = z.object({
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
  doc_font: z
    .enum(["phetsarath", "sans", "looped", "serif", "custom"])
    .default("phetsarath"),
  doc_font_size: z.enum(["sm", "md", "lg"]).default("md"),
});

export type SettingsInput = {
  shop_name: string;
  shop_address: string;
  shop_phone: string;
  shop_email: string;
  doc_header_top: string;
  doc_addr2: string;
  doc_phone2: string;
  rate_THB: string | number;
  rate_USD: string | number;
  bank_info: string;
  doc_remark: string;
  doc_header_align: string;
  doc_title_align: string;
  doc_logo_pos: string;
  doc_totals_pos: string;
  doc_footer_align: string;
  doc_font: string;
  doc_font_size: string;
};

export async function saveSettings(input: SettingsInput): Promise<ActionResult> {
  const session = await requireApp("master", "MANAGE");
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "ຂໍ້ມູນບໍ່ຄົບຖ້ວນ" };

  const entries = Object.entries(parsed.data).map(([key, value]) => ({
    key,
    value: String(value),
  }));
  const before = await prisma.setting.findMany({ where: { key: { in: entries.map((e) => e.key) } } });
  const old = new Map(before.map((b) => [b.key, b.value]));
  const changed = entries.filter((e) => old.get(e.key) !== e.value);
  await prisma.$transaction([
    ...entries.map((e) =>
      prisma.setting.upsert({
        where: { key: e.key },
        update: { value: e.value },
        create: e,
      })
    ),
    // ບັນທຶກສະເພາະຄ່າທີ່ປ່ຽນ (ເຊັ່ນ ອັດຕາແລກປ່ຽນ) — ເກົ່າ → ໃໝ່
    ...(changed.length > 0
      ? [
          prisma.auditLog.create({
            data: {
              userId: session.user.id,
              action: "settings.update",
              refType: "settings",
              detail: Object.fromEntries(changed.map((e) => [e.key, { from: old.get(e.key) ?? null, to: e.value }])),
            },
          }),
        ]
      : []),
  ]);
  revalidatePath("/master/settings");
  revalidatePath("/retail/pos");
  return { ok: true };
}

const LOGO_MAX_BYTES = 500 * 1024; // 500KB — ພຽງພໍສຳລັບໂລໂກ້ ແລະ ບໍ່ຖ່ວງໜ້າພິມ

/** ອັບໂຫຼດໂລໂກ້ຮ້ານ — ເກັບເປັນ data URL ໃນ settings */
export async function saveLogo(formData: FormData): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, error: "ກະລຸນາເລືອກໄຟລ໌ຮູບ" };
  if (!file.type.startsWith("image/"))
    return { ok: false, error: "ຮອງຮັບສະເພາະໄຟລ໌ຮູບ" };
  if (file.size > LOGO_MAX_BYTES)
    return { ok: false, error: "ໄຟລ໌ໃຫຍ່ເກີນ 500KB" };

  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const value = `data:${file.type};base64,${base64}`;
  await prisma.setting.upsert({
    where: { key: "shop_logo" },
    update: { value },
    create: { key: "shop_logo", value },
  });
  revalidatePath("/master/settings");
  return { ok: true };
}

export async function removeLogo(): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  await prisma.setting.deleteMany({ where: { key: "shop_logo" } });
  revalidatePath("/master/settings");
  return { ok: true };
}

/** ອັບໂຫຼດ QR ຈ່າຍເງິນ — ເກັບເປັນ data URL ໃນ settings, ພິມຄູ່ບັນຊີທະນາຄານ */
export async function saveQr(formData: FormData): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  const file = formData.get("qr");
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, error: "ກະລຸນາເລືອກໄຟລ໌ຮູບ" };
  if (!file.type.startsWith("image/"))
    return { ok: false, error: "ຮອງຮັບສະເພາະໄຟລ໌ຮູບ" };
  if (file.size > LOGO_MAX_BYTES)
    return { ok: false, error: "ໄຟລ໌ໃຫຍ່ເກີນ 500KB" };

  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const value = `data:${file.type};base64,${base64}`;
  await prisma.setting.upsert({
    where: { key: "payment_qr" },
    update: { value },
    create: { key: "payment_qr", value },
  });
  revalidatePath("/master/settings");
  return { ok: true };
}

export async function removeQr(): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  await prisma.setting.deleteMany({ where: { key: "payment_qr" } });
  revalidatePath("/master/settings");
  return { ok: true };
}

const FONT_MAX_BYTES = 2 * 1024 * 1024; // 2MB
const FONT_MIME: Record<string, string> = {
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
};

/** ອັບໂຫຼດຟອນເອງ (.ttf/.otf/.woff/.woff2) ສຳລັບເອກະສານພິມ */
export async function saveDocFont(formData: FormData): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  const file = formData.get("font");
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, error: "ກະລຸນາເລືອກໄຟລ໌ຟອນ" };
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = FONT_MIME[ext];
  if (!mime) return { ok: false, error: "ຮອງຮັບສະເພາະ .ttf .otf .woff .woff2" };
  if (file.size > FONT_MAX_BYTES)
    return { ok: false, error: "ໄຟລ໌ໃຫຍ່ເກີນ 2MB" };

  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const name = file.name.replace(/\.[^.]+$/, "");
  await prisma.$transaction([
    prisma.setting.upsert({
      where: { key: "doc_font_custom" },
      update: { value: `data:${mime};base64,${base64}` },
      create: { key: "doc_font_custom", value: `data:${mime};base64,${base64}` },
    }),
    prisma.setting.upsert({
      where: { key: "doc_font_custom_name" },
      update: { value: name },
      create: { key: "doc_font_custom_name", value: name },
    }),
  ]);
  revalidatePath("/master/settings");
  return { ok: true };
}

export async function removeDocFont(): Promise<ActionResult> {
  await requireApp("master", "MANAGE");
  await prisma.$transaction([
    prisma.setting.deleteMany({
      where: { key: { in: ["doc_font_custom", "doc_font_custom_name"] } },
    }),
    // ຖ້າກຳລັງໃຊ້ຟອນອັບໂຫຼດຢູ່ → ກັບໄປຟອນມາດຕະຖານ
    prisma.setting.updateMany({
      where: { key: "doc_font", value: "custom" },
      data: { value: "phetsarath" },
    }),
  ]);
  revalidatePath("/master/settings");
  return { ok: true };
}
