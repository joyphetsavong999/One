import { Prisma } from "../generated/prisma/client";
import type { Db } from "../db";
import { getSettings } from "../settings";

// read model ຂອງແອັບຂໍ້ມູນຮ່ວມ — api ເອີ້ນ, web ໃຊ້ type

export function listCustomers(db: Db) {
  return db.customer.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
}

export function listCategories(db: Db) {
  return db.category.findMany({ orderBy: { name: "asc" } });
}

/** ໜ້າສິນຄ້າ: ຕົ້ນທຶນສົ່ງອອກສະເພາະຜູ້ທີ່ແກ້ໄຂສິນຄ້າໄດ້ (MANAGE) — ຄົນອື່ນໄດ້ 0 */
export async function productsPage(db: Db, withCost: boolean) {
  const [products, categories, units] = await Promise.all([
    db.product.findMany({
      include: {
        category: { select: { name: true } },
        baseUnit: { select: { name: true } },
        units: { include: { unit: { select: { name: true } } } },
      },
      orderBy: { name: "asc" },
    }),
    listCategories(db),
    db.unit.findMany({ orderBy: { name: "asc" } }),
  ]);
  return { products: withCost ? products : products.map((p) => ({ ...p, costPrice: new Prisma.Decimal(0) })), categories, units };
}

/** ໜ້າຕັ້ງຄ່າ: ບໍ່ສົ່ງ base64 ກ້ອນໃຫຍ່ (ໂລໂກ້ / QR) — client ສະແດງຜ່ານ /api/logo, /api/qr */
export async function settingsPage(db: Db) {
  const { shop_logo, payment_qr, ...rest } = await getSettings(db);
  return { settings: { ...rest, shop_logo: "", payment_qr: "" }, hasLogo: !!shop_logo, hasQr: !!payment_qr };
}

export type CustomerRows = Awaited<ReturnType<typeof listCustomers>>;
export type ProductsPage = Awaited<ReturnType<typeof productsPage>>;
export type SettingsPage = Awaited<ReturnType<typeof settingsPage>>;
