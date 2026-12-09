import "server-only";
import { prisma } from "@/core/db/prisma";
import type { SaleData } from "@one/domain/sales/schema";
import { recordSale as recordSaleWith, type RecordSaleOptions, type SaleResult } from "@one/domain/sales/record";

// Public API ຝັ່ງ server ຂອງ domain ການຂາຍ (ໃຊ້ໂດຍ retail) — ໂຕຈິງຢູ່ packages/domain (ໃຊ້ຮ່ວມກັບ api)

export type { RecordSaleOptions, SaleResult };
export { reservedByProduct } from "@one/domain/sales/reserved";

/**
 * ບັນທຶກບິນຂາຍ: ແປງຫົວໜ່ວຍ, ກວດສະຕັອກ, ຊຳລະຫຼາຍຊ່ອງທາງ/ສະກຸນ, ວົງເງິນເຄຣດິດ,
 * ສ້າງບິນ + ຕັດສະຕັອກ + ການຊຳລະ ໃນ transaction ດຽວ. ຜູ້ເອີ້ນກວດສິດ ແລະ revalidate ເອງ.
 */
export function recordSale(userId: string, data: SaleData, opts: RecordSaleOptions): Promise<SaleResult> {
  return recordSaleWith(prisma, userId, data, opts);
}
