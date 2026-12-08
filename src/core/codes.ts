import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** ຄຳນຳໜ້າເລກທີເອກະສານ → ຕາຕະລາງທີ່ນັບ */
export type CodePrefix = "PO" | "INV" | "QT" | "SH" | "SO" | "PR" | "SC";

async function countToday(tx: Tx, prefix: CodePrefix, startsWith: string): Promise<number> {
  const where = { code: { startsWith } };
  switch (prefix) {
    case "PO":
      return tx.purchase.count({ where });
    case "QT":
      return tx.quotation.count({ where });
    case "INV":
      return tx.sale.count({ where });
    case "SH":
      return tx.cashShift.count({ where });
    case "SO":
      return tx.salesOrder.count({ where });
    case "PR":
      return tx.purchaseRequest.count({ where });
    default:
      throw new Error(`nextCode: prefix ${prefix} not wired yet`);
  }
}

/** ເລກທີເອກະສານແບບ run ຕໍ່ວັນ ເຊັ່ນ PO-20260712-001 / INV-... / QT-... / SH-... */
export async function nextCode(tx: Tx, prefix: CodePrefix): Promise<string> {
  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const codePrefix = `${prefix}-${dateStr}-`;
  const count = await countToday(tx, prefix, codePrefix);
  return `${codePrefix}${String(count + 1).padStart(3, "0")}`;
}
