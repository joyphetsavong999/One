import "server-only";
import { apiFetch, ApiError } from "@/core/api-client";
import type { Serialized } from "@/core/db/serialize";
import type { QuoteDocumentData, SaleDocumentData } from "@one/domain/sales/documents";

// ອ່ານເອກະສານພິມຈາກ api — ບໍ່ພົບ = null

async function getOrNull<T>(path: string): Promise<T | null> {
  const res = await apiFetch(path);
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, `API ${res.status}`);
  return (await res.json()) as T;
}

export const getSaleDocument = (id: string) => getOrNull<Serialized<SaleDocumentData>>(`/sales/${encodeURIComponent(id)}/document`);
export const getQuoteDocument = (id: string) => getOrNull<Serialized<QuoteDocumentData>>(`/sales/quotes/${encodeURIComponent(id)}/document`);

/** snapshot ເອກະສານທີ່ພິມ (HTML) */
export const getPrintedDoc = (id: string) =>
  getOrNull<{ id: string; docType: string; createdAt: string; html: string }>(`/sales/printed-docs/${encodeURIComponent(id)}`);
