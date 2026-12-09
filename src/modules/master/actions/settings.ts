"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/core/access/guard";
import { apiForm, apiSend } from "@/core/api-client";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/master/settings.service.ts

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

async function done(p: Promise<ActionResult>, extra?: string): Promise<ActionResult> {
  const r = await p;
  if (r.ok) {
    revalidatePath("/master/settings");
    if (extra) revalidatePath(extra);
  }
  return r;
}

/** ສົ່ງໄຟລ໌ (field ໃນຟອມເດີມ) ໄປ api ເປັນ field "file"; ໃຫຍ່ເກີນ → ຂໍ້ຄວາມຄືເດີມ */
async function upload(path: string, formData: FormData, field: string, tooLarge: string): Promise<ActionResult> {
  const file = formData.get(field);
  const form = new FormData();
  if (file instanceof File && file.size > 0) form.set("file", file, file.name);
  const r = await apiForm<ActionResult>(path, form);
  if (!r.ok && r.error === "TOO_LARGE") return { ok: false, error: tooLarge };
  if (r.ok) revalidatePath("/master/settings");
  return r;
}

export async function saveSettings(input: SettingsInput): Promise<ActionResult> {
  return done(apiSend("PUT", "/master/settings", input), "/retail/pos");
}

/** ອັບໂຫຼດໂລໂກ້ຮ້ານ (≤ 500KB) */
export async function saveLogo(formData: FormData): Promise<ActionResult> {
  return upload("/master/settings/logo", formData, "logo", "ໄຟລ໌ໃຫຍ່ເກີນ 500KB");
}

export async function removeLogo(): Promise<ActionResult> {
  return done(apiSend("DELETE", "/master/settings/logo"));
}

/** ອັບໂຫຼດ QR ຈ່າຍເງິນ (≤ 500KB) */
export async function saveQr(formData: FormData): Promise<ActionResult> {
  return upload("/master/settings/qr", formData, "qr", "ໄຟລ໌ໃຫຍ່ເກີນ 500KB");
}

export async function removeQr(): Promise<ActionResult> {
  return done(apiSend("DELETE", "/master/settings/qr"));
}

/** ອັບໂຫຼດຟອນເອກະສານ (.ttf/.otf/.woff/.woff2, ≤ 2MB) */
export async function saveDocFont(formData: FormData): Promise<ActionResult> {
  return upload("/master/settings/font", formData, "font", "ໄຟລ໌ໃຫຍ່ເກີນ 2MB");
}

export async function removeDocFont(): Promise<ActionResult> {
  return done(apiSend("DELETE", "/master/settings/font"));
}
