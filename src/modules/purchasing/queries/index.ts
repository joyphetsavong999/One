import "server-only";
import { apiGet } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { PriceRows, PurchasesPage, ReorderPage, RequestsPage, SupplierRows, ToReceiveRows } from "@one/domain/purchasing/queries";

// ອ່ານຂໍ້ມູນແອັບຈັດຊື້ຈາກ api (NestJS) — Decimal / Date ກາຍເປັນ string (Serialized)

export const listSuppliers = () => apiGet<Serialized<SupplierRows>>("/purchasing/suppliers");
export const getPurchasesPageData = () => apiGet<Serialized<PurchasesPage>>("/purchasing/purchases");
/** PO ທີ່ລໍຖ້າຮັບເຄື່ອງ (ໜ້າ "ຮັບເຄື່ອງເຂົ້າ" ຂອງແອັບສາງ) — ສິດສາງ ຫຼືຈັດຊື້ */
export const listPurchasesToReceive = () => apiGet<Serialized<ToReceiveRows>>("/purchasing/to-receive");
export const getRequestsPageData = () => apiGet<Serialized<RequestsPage>>("/purchasing/requests");
export const getReorderPageData = () => apiGet<Serialized<ReorderPage>>("/purchasing/reorder");
export const getPriceComparison = () => apiGet<Serialized<PriceRows>>("/purchasing/prices");
