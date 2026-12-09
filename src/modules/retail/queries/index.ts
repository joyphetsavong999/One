import "server-only";
import { apiGet } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { PosPage, PrintedDocRows, SalesHistoryRows, ShiftsPage } from "@one/domain/retail/queries";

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
