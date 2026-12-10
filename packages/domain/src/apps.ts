/** ລະຫັດແອັບທັງ 11 ຕາມລຳດັບໃນ launcher (ລາຍລະອຽດ UI ຢູ່ src/core/apps.ts ຂອງ web — ຕ້ອງກົງກັນ, ມີ test ກວດ) */
export const APP_KEYS = [
  "retail",
  "wholesale",
  "purchasing",
  "warehouse",
  "delivery",
  "accounting",
  "hr",
  "exec",
  "master",
  "access",
  "manual",
] as const;

export type AppKey = (typeof APP_KEYS)[number];
