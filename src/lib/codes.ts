import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** ເລກທີເອກະສານແບບ run ຕໍ່ວັນ ເຊັ່ນ PO-20260712-001 / INV-20260712-001 */
export async function nextCode(tx: Tx, prefix: "PO" | "INV"): Promise<string> {
  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const codePrefix = `${prefix}-${dateStr}-`;
  const count =
    prefix === "PO"
      ? await tx.purchase.count({ where: { code: { startsWith: codePrefix } } })
      : await tx.sale.count({ where: { code: { startsWith: codePrefix } } });
  return `${codePrefix}${String(count + 1).padStart(3, "0")}`;
}
