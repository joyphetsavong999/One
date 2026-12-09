import "server-only";
import { apiGet } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { CustomerRows, ProductsPage, SettingsPage } from "@one/domain/master/queries";

// ອ່ານຂໍ້ມູນແອັບຂໍ້ມູນຮ່ວມຈາກ api (NestJS) — Decimal / Date ກາຍເປັນ string (Serialized)

/** ຕົ້ນທຶນເປັນ "0" ຖ້າບໍ່ມີສິດ MANAGE (api ຕັດສິນ) */
export const getProductsPageData = () => apiGet<Serialized<ProductsPage>>("/master/products");
export const listCustomers = () => apiGet<Serialized<CustomerRows>>("/master/customers");
export const settingsPage = () => apiGet<SettingsPage>("/master/settings");
