import type { Db } from "../db";

// ຕົວເລືອກສິນຄ້າ / ລູກຄ້າ ທີ່ແອັບອື່ນໃຊ້ເລືອກ (ໃຊ້ຮ່ວມ web + api)

/**
 * ສິນຄ້າທີ່ເປີດໃຊ້ + ຫົວໜ່ວຍຂາຍ (ໃຊ້ໃນ POS, ໃບສະເໜີລາຄາ). ບໍ່ສົ່ງຕົ້ນທຶນ —
 * ຂໍ້ມູນນີ້ໄປຮອດ browser ຂອງພະນັກງານຂາຍ. ໃບຮັບເຄື່ອງທີ່ຕ້ອງໃຊ້ຕົ້ນທຶນ ໃຊ້ listActiveProductsWithCost
 */
export function listActiveProductsWithUnits(db: Db) {
  return db.product.findMany({
    where: { isActive: true },
    omit: { costPrice: true },
    include: {
      baseUnit: { select: { name: true } },
      units: { include: { unit: { select: { name: true } } } },
    },
    orderBy: { name: "asc" },
  });
}

/** ຄືກັນ ແຕ່ມີຕົ້ນທຶນ — ສະເພາະໜ້າທີ່ຕ້ອງໃຊ້ (ໃບຮັບເຄື່ອງ: ຕົ້ນທຶນຕັ້ງຕົ້ນ) */
export function listActiveProductsWithCost(db: Db) {
  return db.product.findMany({
    where: { isActive: true },
    include: {
      baseUnit: { select: { name: true } },
      units: { include: { unit: { select: { name: true } } } },
    },
    orderBy: { name: "asc" },
  });
}

/** ລູກຄ້າທີ່ເປີດໃຊ້ (ຕົວເລືອກໃນ POS / ໃບສະເໜີລາຄາ) */
export function listCustomerOptions(db: Db) {
  return db.customer.findMany({
    where: { isActive: true },
    select: { id: true, name: true, phone: true, address: true, priceTier: true },
    orderBy: { name: "asc" },
  });
}
