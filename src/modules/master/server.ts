import "server-only";
import { prisma } from "@/core/db/prisma";
import * as pickers from "@one/domain/master/pickers";
import { listCategories as listCategoriesWith } from "@one/domain/master/queries";

// Public API ຝັ່ງ server ຂອງ module master (ຂໍ້ມູນຮ່ວມ) — ໂຕຈິງຢູ່ packages/domain (ໃຊ້ຮ່ວມກັບ api).
// ສິນຄ້າ/ລູກຄ້າ ທີ່ແອັບອື່ນໃຊ້ເລືອກ. ຈະລຶບເມື່ອແອັບຂາຍ/ຈັດຊື້/ສາງ ຍ້າຍໄປ api ໝົດ.

export const listActiveProductsWithUnits = () => pickers.listActiveProductsWithUnits(prisma);
export const listActiveProductsWithCost = () => pickers.listActiveProductsWithCost(prisma);
export const listCustomerOptions = () => pickers.listCustomerOptions(prisma);
export const listCategories = () => listCategoriesWith(prisma);
