import type { Db } from "../db";

/** ກະທີ່ເປີດຢູ່ຂອງຜູ້ໃຊ້ (ຂາຍໃນ POS ໄດ້ສະເພາະເມື່ອມີກະເປີດ) */
export function getOpenShift(db: Db, userId: string) {
  return db.cashShift.findFirst({ where: { userId, status: "OPEN" }, orderBy: { openedAt: "desc" } });
}
