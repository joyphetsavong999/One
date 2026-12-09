import "server-only";
import { apiGet } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { PosPage, PrintedDocRows, SalesHistoryRows, ShiftsPage } from "@one/domain/retail/queries";
import type { DailyReport } from "@one/domain/retail/report";
import type { ReturnRows } from "@one/domain/retail/returns";
import type { RetailDebtors } from "@one/domain/retail/debtors";
import type { PriceCheckCategory } from "@one/domain/retail/price-check";

// ອ່ານຂໍ້ມູນແອັບຂາຍໜ້າຮ້ານຈາກ api (NestJS) — Decimal / Date ກາຍເປັນ string (Serialized)

export const listSalesHistory = () => apiGet<Serialized<SalesHistoryRows>>("/retail/sales");

/** ຂໍ້ມູນໜ້າ POS (+ ໂຫຼດໃບສະເໜີລາຄາເຂົ້າກະຕ່າ ຖ້າເປີດຈາກໃບສະເໜີ) */
export const getPosPageData = (quoteId: string | undefined) =>
  apiGet<Serialized<PosPage>>(`/retail/pos${quoteId ? `?quote=${encodeURIComponent(quoteId)}` : ""}`);

/** ເອກະສານທີ່ພິມ (ສຳເນົາ) — ກັ່ນຕອງຕາມບິນຂາຍ / ໃບສະເໜີລາຄາ */
export const listPrintedDocs = (filter: "SALE" | "QUOTE" | null) =>
  apiGet<Serialized<PrintedDocRows>>(`/retail/documents${filter ? `?kind=${filter}` : ""}`);

/** ໜ້າກະເງິນສົດ: ກະທີ່ເປີດຢູ່ຂອງຂ້ອຍ (+ ສະຫຼຸບສົດ) ແລະປະຫວັດກະ (ທຸກຄົນ ຖ້າເປັນຜູ້ຈັດການ — api ກວດສິດເອງ) */
export const getShiftsPageData = () => apiGet<Serialized<ShiftsPage>>("/retail/shifts");

/** ກະທີ່ເປີດຢູ່ຂອງຂ້ອຍ (ໜ້າ POS ໃຊ້ກວດວ່າຕ້ອງເປີດກະກ່ອນ) */
export async function getMyOpenShift() {
  return (await apiGet<{ shift: Serialized<ShiftsPage["open"]> }>("/retail/shifts/mine")).shift;
}

/** ລາຍງານປະຈຳວັນ (YYYY-MM-DD). api ບັງຄັບໃຫ້ຜູ້ທີ່ບໍ່ມີສິດ MANAGE ເຫັນແຕ່ຍອດຂອງຕົນເອງ */
export const getDailyReport = (date: string, userId?: string) =>
  apiGet<Serialized<DailyReport>>(
    `/retail/report?date=${encodeURIComponent(date)}${userId ? `&userId=${encodeURIComponent(userId)}` : ""}`
  );

/** ໃບຮັບຄືນ (YYYY-MM-DD, ລວມວັນ to) */
export const listReturns = (from: string, to: string) =>
  apiGet<Serialized<ReturnRows>>(`/retail/returns?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);

/** ລູກໜີ້ໜ້າຮ້ານ ຈັດກຸ່ມຕາມລູກຄ້າ + ສະຫຼຸບ */
export const listRetailDebtors = () => apiGet<Serialized<RetailDebtors>>("/retail/debtors");

/** ໝວດສິນຄ້າທີ່ມີສິນຄ້າເປີດໃຊ້ (ປຸ່ມໝວດໃນໜ້າກວດລາຄາ) */
export const listPriceCheckCategories = async () =>
  (await apiGet<{ categories: PriceCheckCategory[] }>("/retail/price-check/categories")).categories;
