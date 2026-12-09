import "server-only";
import { apiGet, apiSend } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { AppCounts, DashboardData, Overview, ProductNameRows, ReportRangeData } from "@one/domain/exec/queries";

// ອ່ານຂໍ້ມູນແອັບຜູ້ບໍລິຫານຈາກ api (NestJS) — Decimal / Date ກາຍເປັນ string (Serialized)

/** ພາບລວມ + ພາບລວມທຸກແອັບ (ຕົວເລກເງິນ / ກຳໄລ api ສົ່ງສະເພາະຜູ້ມີສິດ exec.viewProfit) */
export const getDashboardData = () => apiGet<Serialized<DashboardData> & { overview: Overview }>("/exec/dashboard");

/** ບິນ + ຄ່າໃຊ້ຈ່າຍ ໃນຊ່ວງວັນທີ (ລາຍງານ) */
export const getReportRangeData = (from: Date, toEnd: Date) =>
  apiGet<Serialized<ReportRangeData>>(`/exec/reports?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(toEnd.toISOString())}`);

/** ຊື່ສິນຄ້າ + ຫົວໜ່ວຍຖານ ສຳລັບລາຍງານສິນຄ້າຂາຍດີ */
export const getProductNames = (ids: string[]) => apiSend<ProductNameRows>("POST", "/exec/product-names", { ids });

/** ຕົວເລກ "ວຽກທີ່ຕ້ອງເຮັດ" ໃນກ່ອງແອັບຂອງ launcher — api ຄິດສະເພາະແອັບທີ່ຜູ້ໃຊ້ມີສິດ */
export const getAppCounts = (visible: string[]) => apiGet<AppCounts>(`/exec/app-counts?apps=${encodeURIComponent(visible.join(","))}`);

/** ແຈ້ງເຕືອນທີ່ຍັງບໍ່ອ່ານ ແຍກຕາມແອັບ */
export const getUnreadByApp = () => apiGet<Record<string, number>>("/notifications/unread-by-app");
