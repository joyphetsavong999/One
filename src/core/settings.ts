import { prisma } from "@/core/db/prisma";
import * as domain from "@one/domain/settings";

// ໂຕຈິງຢູ່ packages/domain — ບ່ອນນີ້ຜູກກັບ prisma ຂອງ web (ໃຊ້ໃນໜ້າພິມ, launcher, manifest …)
export type { ShopSettings } from "@one/domain/settings";
export const getSettings = () => domain.getSettings(prisma);
export const getExchangeRates = () => domain.getExchangeRates(prisma);
