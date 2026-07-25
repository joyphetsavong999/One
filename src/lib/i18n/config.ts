import { t as lo, type Dict } from "./lo";
import { en } from "./en";
import { zh } from "./zh";

export const LANGS = ["lo", "en", "zh"] as const;
export type Lang = (typeof LANGS)[number];

export const DEFAULT_LANG: Lang = "lo";
export const LANG_COOKIE = "lang";

/** ຊື່ພາສາສະແດງໃນຕົວສະຫຼັບ — ຂຽນດ້ວຍພາສາຂອງຕົນເອງ */
export const LANG_LABEL: Record<Lang, string> = {
  lo: "ລາວ",
  en: "English",
  zh: "中文",
};

export const dicts: Record<Lang, Dict> = { lo, en, zh };

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

export type { Dict };
