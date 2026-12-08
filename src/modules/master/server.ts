import "server-only";
import { prisma } from "@/core/db/prisma";

// Public API ຝັ່ງ server ຂອງ module master (ຂໍ້ມູນຮ່ວມ) — ສິນຄ້າ/ລູກຄ້າ ທີ່ແອັບອື່ນໃຊ້ເລືອກ

/** ສິນຄ້າທີ່ເປີດໃຊ້ + ຫົວໜ່ວຍຂາຍ (ໃຊ້ໃນ POS, ໃບສະເໜີລາຄາ, ໃບຮັບເຄື່ອງ) */
export function listActiveProductsWithUnits() {
  return prisma.product.findMany({
    where: { isActive: true },
    include: {
      baseUnit: { select: { name: true } },
      units: { include: { unit: { select: { name: true } } } },
    },
    orderBy: { name: "asc" },
  });
}

/** ລູກຄ້າທີ່ເປີດໃຊ້ (ຕົວເລືອກໃນ POS / ໃບສະເໜີລາຄາ) */
export function listCustomerOptions() {
  return prisma.customer.findMany({
    where: { isActive: true },
    select: { id: true, name: true, phone: true, address: true, priceTier: true },
    orderBy: { name: "asc" },
  });
}

export function listCategories() {
  return prisma.category.findMany({ orderBy: { name: "asc" } });
}
