"use server";

import type { ActionResult } from "@/core/access/guard";
import { apiSend } from "@/core/api-client";
import type { SavePrintedDocInput } from "@one/domain/sales/inputs";

// ໂຕກາງ (BFF): logic ຢູ່ api/src/sales/printed-docs.service.ts

export type { SavePrintedDocInput } from "@one/domain/sales/inputs";

/** ເກັບສຳເນົາເອກະສານທີ່ພິມ — ເກັບຕົວລ່າສຸດຕໍ່ (ເອກະສານ + docType) */
export async function savePrintedDoc(input: SavePrintedDocInput): Promise<ActionResult> {
  return apiSend<ActionResult>("POST", "/sales/printed-docs", input);
}
