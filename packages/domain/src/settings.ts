import type { Db } from "./db";

export type ShopSettings = {
  shop_name: string;
  shop_address: string;
  shop_phone: string;
  shop_email: string; // ອີເມວຮ້ານ — ພິມໃນຫົວເອກະສານ
  doc_header_top: string; // ຫົວຈົດໝາຍຊັ້ນເທິງ (ສຳນັກງານໃຫຍ່) — ພິມເໜືອເສັ້ນຄັ່ນ, ຫຼາຍແຖວ
  doc_addr2: string; // ທີ່ຢູ່ສາຂາ 2 — ພິມແທນທີ່ຢູ່ຫຼັກ ເມື່ອເລືອກຫົວສາຂາ 2
  doc_phone2: string; // ເບີໂທສາຂາ 2
  rate_THB: string;
  rate_USD: string;
  bank_info: string; // ບັນຊີທະນາຄານ — ພິມທ້າຍບິນ (ແຍກແຖວດ້ວຍຂຶ້ນແຖວໃໝ່)
  doc_remark: string; // ໝາຍເຫດທ້າຍບິນ ເຊັ່ນ ເງື່ອນໄຂຮັບປ່ຽນ/ຄືນສິນຄ້າ
  shop_logo: string; // ໂລໂກ້ຮ້ານ — data URL (base64) ພິມຫົວບິນ/ສະແດງໃນແອັບ
  payment_qr: string; // QR ຈ່າຍເງິນ — data URL (base64) ພິມຄູ່ບັນຊີທະນາຄານ
  // ຮູບແບບເອກະສານພິມ (ບິນ/ໃບສະເໜີ)
  doc_header_align: string; // ຈັດວາງຫົວເອກະສານ: left | center | right
  doc_title_align: string; // ຈັດວາງຊື່ເອກະສານ: left | center | right
  doc_logo_pos: string; // ຕຳແໜ່ງໂລໂກ້: left | right
  doc_totals_pos: string; // ຕຳແໜ່ງຍອດເງິນ: left | right
  doc_footer_align: string; // ຈັດວາງໝາຍເຫດທ້າຍບິນ: left | center | right
  doc_font: string; // ຟອນເອກະສານ: phetsarath | sans | looped | serif | custom
  doc_font_size: string; // ຂະໜາດຕົວອັກສອນ: sm | md | lg
  doc_font_custom_name: string; // ຊື່ຟອນທີ່ອັບໂຫຼດເອງ (ໄຟລ໌ເກັບໃນ key doc_font_custom)
  pos_max_discount_pct: string; // ສ່ວນຫຼຸດລວມສູງສຸດ (%) ທີ່ແຄຊເຊຍໃຫ້ໄດ້ໂດຍບໍ່ຕ້ອງໃຫ້ຫົວໜ້າອະນຸຍາດ
};

const DEFAULTS: ShopSettings = {
  shop_name: "",
  shop_address: "",
  shop_phone: "",
  shop_email: "",
  doc_header_top: "",
  doc_addr2: "",
  doc_phone2: "",
  rate_THB: "0",
  rate_USD: "0",
  bank_info: "",
  doc_remark: "",
  shop_logo: "",
  payment_qr: "",
  doc_header_align: "center",
  doc_title_align: "center",
  doc_logo_pos: "left",
  doc_totals_pos: "right",
  doc_footer_align: "left",
  doc_font: "phetsarath",
  doc_font_size: "md",
  doc_font_custom_name: "",
  pos_max_discount_pct: "5",
};

/** ອ່ານການຕັ້ງຄ່າທັງໝົດຈາກຕາຕະລາງ settings (key-value)
 *  ຍົກເວັ້ນ doc_font_custom (ໄຟລ໌ຟອນກ້ອນໃຫຍ່) — ເສີບຜ່ານ /api/font ແທນ */
export async function getSettings(db: Db): Promise<ShopSettings> {
  const rows = await db.setting.findMany({
    where: { key: { not: "doc_font_custom" } },
  });
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { ...DEFAULTS, ...map } as ShopSettings;
}

/** ເຣດແລກປ່ຽນ 1 ຫົວໜ່ວຍຕ່າງປະເທດ = ? LAK */
export async function getExchangeRates(db: Db): Promise<{ THB: number; USD: number }> {
  const s = await getSettings(db);
  return { THB: Number(s.rate_THB) || 0, USD: Number(s.rate_USD) || 0 };
}

/** ສ່ວນຫຼຸດລວມສູງສຸດ (%) ຂອງແຄຊເຊຍ — ຄ່າຜິດ = 5 */
export function posMaxDiscountPct(settings: Pick<ShopSettings, "pos_max_discount_pct">): number {
  const n = Number(settings.pos_max_discount_pct);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 5;
}
