import { prisma } from "@/lib/prisma";

export type ShopSettings = {
  shop_name: string;
  shop_address: string;
  shop_phone: string;
  rate_THB: string;
  rate_USD: string;
  bank_info: string; // ບັນຊີທະນາຄານ — ພິມທ້າຍບິນ (ແຍກແຖວດ້ວຍຂຶ້ນແຖວໃໝ່)
  doc_remark: string; // ໝາຍເຫດທ້າຍບິນ ເຊັ່ນ ເງື່ອນໄຂຮັບປ່ຽນ/ຄືນສິນຄ້າ
};

const DEFAULTS: ShopSettings = {
  shop_name: "",
  shop_address: "",
  shop_phone: "",
  rate_THB: "0",
  rate_USD: "0",
  bank_info: "",
  doc_remark: "",
};

/** ອ່ານການຕັ້ງຄ່າທັງໝົດຈາກຕາຕະລາງ settings (key-value) */
export async function getSettings(): Promise<ShopSettings> {
  const rows = await prisma.setting.findMany();
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { ...DEFAULTS, ...map } as ShopSettings;
}

/** ເຣດແລກປ່ຽນ 1 ຫົວໜ່ວຍຕ່າງປະເທດ = ? LAK */
export async function getExchangeRates(): Promise<{ THB: number; USD: number }> {
  const s = await getSettings();
  return { THB: Number(s.rate_THB) || 0, USD: Number(s.rate_USD) || 0 };
}
