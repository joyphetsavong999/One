import "server-only";
import { apiFetch, apiGet, ApiError } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { LowStockRows, PickingData, StockCountDetail, StockCountRows, StockPage } from "@one/domain/warehouse/queries";

// ອ່ານຂໍ້ມູນແອັບສາງຈາກ api (NestJS) — Decimal / Date ກາຍເປັນ string (Serialized)

export const getStockPageData = () => apiGet<Serialized<StockPage>>("/warehouse/stock");
export const listStockCounts = () => apiGet<Serialized<StockCountRows>>("/warehouse/counts");
/** ໝວດສິນຄ້າ (ເລືອກນັບສະຕັອກເທື່ອລະໝວດ) */
export const listCategories = () => apiGet<{ id: string; name: string }[]>("/warehouse/categories");
export const getPickingData = () => apiGet<Serialized<PickingData>>("/warehouse/picking");
/** ສິນຄ້າໃກ້ໝົດ (ສະຕັອກ < ຈຸດສັ່ງຊື້) ພ້ອມຈຳນວນທີ່ຖືກຈອງ */
export const getLowStock = () => apiGet<LowStockRows>("/warehouse/low-stock");

/** ໃບນັບສະຕັອກ + ສະຕັອກປັດຈຸບັນ — ບໍ່ພົບ = null */
export async function getStockCount(id: string): Promise<Serialized<StockCountDetail> | null> {
  const res = await apiFetch(`/warehouse/counts/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, `API ${res.status}`);
  return (await res.json()) as Serialized<StockCountDetail>;
}
