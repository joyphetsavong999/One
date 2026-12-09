import "server-only";
import { apiGet } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { DebtorRows, QuotesPage, SalesOrderRows } from "@one/domain/wholesale/queries";

// ອ່ານຂໍ້ມູນແອັບຂາຍສົ່ງຈາກ api (NestJS) — Decimal / Date ກາຍເປັນ string (Serialized)

/** ບິນທີ່ຍັງຄ້າງຊຳລະ (ລູກໜີ້) */
export const listDebtorSales = () => apiGet<Serialized<DebtorRows>>("/wholesale/debtors");
export const getQuotesPageData = () => apiGet<Serialized<QuotesPage>>("/wholesale/quotes");
/** ໃບສັ່ງຂາຍ + ລາຍການ (ສັ່ງ / ອອກບິນແລ້ວ) + ບິນທີ່ອອກຈາກໃບນັ້ນ */
export const listSalesOrders = () => apiGet<Serialized<SalesOrderRows>>("/wholesale/orders");
