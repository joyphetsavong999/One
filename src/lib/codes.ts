import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** ເລກທີເອກະສານແບບ run ຕໍ່ວັນ ເຊັ່ນ PO-20260712-001 / INV-... / QT-... */
export async function nextCode(tx: Tx, prefix: "PO" | "INV" | "QT"): Promise<string> {
  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const codePrefix = `${prefix}-${dateStr}-`;
  const where = { code: { startsWith: codePrefix } };
  const count =
    prefix === "PO"
      ? await tx.purchase.count({ where })
      : prefix === "QT"
        ? await tx.quotation.count({ where })
        : await tx.sale.count({ where });
  return `${codePrefix}${String(count + 1).padStart(3, "0")}`;
}
