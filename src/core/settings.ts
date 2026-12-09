import "server-only";
import { apiGet } from "@/core/api-client";
import type { ShopSettings } from "@one/domain/settings";

// ການຕັ້ງຄ່າຮ້ານຈາກ api (login ແລ້ວ) — ໃຊ້ໃນໜ້າພິມ, launcher
export type { ShopSettings } from "@one/domain/settings";
export const getSettings = () => apiGet<ShopSettings>("/shop/settings");
export const getExchangeRates = () => apiGet<{ THB: number; USD: number }>("/shop/rates");
