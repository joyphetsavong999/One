import "dotenv/config";
import { PrismaClient } from "../../packages/domain/src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  // ── ຜູ້ໃຊ້ເລີ່ມຕົ້ນ ──
  const passwordHash = await bcrypt.hash("admin123", 10);
  const admin = await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      passwordHash,
      name: "ເຈົ້າຂອງຮ້ານ",
      role: "OWNER",
    },
  });

  // ເຈົ້າຂອງຮ້ານ = ພະນັກງານ E-000 (login ດ້ວຍລະຫັດພະນັກງານໄດ້). ບໍ່ແຕະຖ້າຜູກໄວ້ແລ້ວ
  if (!admin.employeeId) {
    const employee = await prisma.employee.upsert({
      where: { code: "E-000" },
      update: {},
      create: { code: "E-000", name: admin.name },
    });
    const taken = await prisma.user.findUnique({ where: { employeeId: employee.id } });
    if (!taken) {
      await prisma.user.update({ where: { id: admin.id }, data: { employeeId: employee.id } });
    }
  }
  // ກຸ່ມສິດເລີ່ມຕົ້ນ ("ຜູ້ຈັດການ", "ພະນັກງານຂາຍ") ສ້າງໂດຍ migration 20261208150000

  // ── ການຕັ້ງຄ່າ ──
  const settings: Record<string, string> = {
    shop_name: "ຮ້ານຂາຍເຫຼັກ",
    shop_address: "",
    shop_phone: "",
    rate_THB: "640", // 1 THB = ? LAK
    rate_USD: "21800", // 1 USD = ? LAK
  };
  for (const [key, value] of Object.entries(settings)) {
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value },
    });
  }

  // ── ຫົວໜ່ວຍ ──
  const unitNames = ["ເສັ້ນ", "ມັດ", "ກກ.", "ແຜ່ນ", "ແມັດ", "ໂຕ", "ມ້ວນ", "ອັນ"];
  const units: Record<string, string> = {};
  for (const name of unitNames) {
    const u = await prisma.unit.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    units[name] = u.id;
  }

  // ── ໝວດສິນຄ້າ ──
  const categoryNames = [
    "ເຫຼັກເສັ້ນ",
    "ເຫຼັກກ່ອງ",
    "ເຫຼັກແຜ່ນ",
    "ເຫຼັກຮາງ",
    "ທໍ່ເຫຼັກ",
    "ລວດ",
    "ອຸປະກອນ",
  ];
  const categories: Record<string, string> = {};
  for (const name of categoryNames) {
    const c = await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    categories[name] = c.id;
  }

  // ── ສິນຄ້າຕົວຢ່າງ ──
  const sampleProducts = [
    {
      sku: "RB12-SD40",
      name: "ເຫຼັກເສັ້ນຂໍ້ອ້ອຍ 12ມມ SD40 ຍາວ 10ມ",
      category: "ເຫຼັກເສັ້ນ",
      baseUnit: "ເສັ້ນ",
      weightPerUnit: "8.88",
      costPrice: "85000",
      sellPrice: "95000",
      minStock: "50",
      extraUnits: [{ unit: "ມັດ", factor: "10", sellPrice: "930000" }],
    },
    {
      sku: "RB9-SR24",
      name: "ເຫຼັກເສັ້ນກົມ 9ມມ SR24 ຍາວ 10ມ",
      category: "ເຫຼັກເສັ້ນ",
      baseUnit: "ເສັ້ນ",
      weightPerUnit: "5.00",
      costPrice: "48000",
      sellPrice: "55000",
      minStock: "50",
      extraUnits: [{ unit: "ມັດ", factor: "10", sellPrice: "540000" }],
    },
    {
      sku: "SQ25-1.8",
      name: "ເຫຼັກກ່ອງ 25×25ມມ ໜາ 1.8ມມ ຍາວ 6ມ",
      category: "ເຫຼັກກ່ອງ",
      baseUnit: "ເສັ້ນ",
      weightPerUnit: "7.90",
      costPrice: "70000",
      sellPrice: "80000",
      minStock: "30",
      extraUnits: [],
    },
    {
      sku: "PL3-4x8",
      name: "ເຫຼັກແຜ່ນດຳ ໜາ 3ມມ 4×8 ຟຸດ",
      category: "ເຫຼັກແຜ່ນ",
      baseUnit: "ແຜ່ນ",
      weightPerUnit: "70.00",
      costPrice: "950000",
      sellPrice: "1050000",
      minStock: "10",
      extraUnits: [],
    },
    {
      sku: "WIRE-BLK",
      name: "ລວດມັດເຫຼັກດຳ",
      category: "ລວດ",
      baseUnit: "ກກ.",
      weightPerUnit: "1.00",
      costPrice: "18000",
      sellPrice: "22000",
      minStock: "20",
      extraUnits: [{ unit: "ມ້ວນ", factor: "25", sellPrice: "520000" }],
    },
  ];

  for (const p of sampleProducts) {
    const product = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: {
        sku: p.sku,
        name: p.name,
        categoryId: categories[p.category],
        baseUnitId: units[p.baseUnit],
        weightPerUnit: p.weightPerUnit,
        costPrice: p.costPrice,
        sellPrice: p.sellPrice,
        minStock: p.minStock,
      },
    });
    for (const eu of p.extraUnits) {
      await prisma.productUnit.upsert({
        where: {
          productId_unitId: { productId: product.id, unitId: units[eu.unit] },
        },
        update: {},
        create: {
          productId: product.id,
          unitId: units[eu.unit],
          factor: eu.factor,
          sellPrice: eu.sellPrice,
        },
      });
    }
  }

  console.log("Seed completed");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
