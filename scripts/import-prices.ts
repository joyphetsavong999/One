// นำเข้า/อัปเดตราคาสินค้าจากไฟล์ราคา Excel ของร้าน
// ใช้: npx tsx scripts/import-prices.ts [path-to-xlsx]   (ค่าเริ่มต้น: Product_Price/Price.xlsx)
// - upsert ตาม SKU → รันซ้ำได้ทุกครั้งที่ราคาเปลี่ยน (อัปเดตราคา/น้ำหนัก ไม่แตะสต็อก)
// - เหล็กเส้น SD/SR ที่มีข้อมูล เส้น/ตัน + ราคา/ตัน → สร้างหน่วยขาย "ໂຕນ" ให้ด้วย
import "dotenv/config";
import * as XLSX from "xlsx";
import { PrismaClient, Prisma } from "../packages/domain/src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// คอลัมน์ในไฟล์: A=หมวด B=ขนาด C=ขายย่อย D=ส่งเงินสด E=ส่งเครดิต F=โครงการ
//               G=เงินสด H=น้ำหนัก/เส้น(กก.) I=ราคา/ตันย่อย ... L=เส้น/ตัน
type Row = (string | number)[];

/** หมวดในไฟล์ → หมวดในระบบ + หน่วยฐาน + prefix ของ SKU */
const CAT_MAP: Record<
  string,
  { category: string; unit: string; prefix: string; namePrefix?: string }
> = {
  "ເຫຼັກກ່ອງ": { category: "ເຫຼັກກ່ອງ", unit: "ເສັ້ນ", prefix: "BOX" },
  "ເຫຼັກແປັບກົມ": { category: "ເຫຼັກແປັບກົມ", unit: "ເສັ້ນ", prefix: "PIPE" },
  SD40: { category: "ເຫຼັກເສັ້ນ", unit: "ເສັ້ນ", prefix: "SD40", namePrefix: "ເຫຼັກເສັ້ນ SD40" },
  SD50: { category: "ເຫຼັກເສັ້ນ", unit: "ເສັ້ນ", prefix: "SD50", namePrefix: "ເຫຼັກເສັ້ນ SD50" },
  SR24: { category: "ເຫຼັກເສັ້ນ", unit: "ເສັ້ນ", prefix: "SR24", namePrefix: "ເຫຼັກເສັ້ນ SR24" },
  SR24F: { category: "ເຫຼັກເສັ້ນ", unit: "ເສັ້ນ", prefix: "SR24F", namePrefix: "ເຫຼັກເສັ້ນ SR24F" },
  "ເຫຼັກວາຍເມດ": { category: "ເຫຼັກວາຍເມດ", unit: "ມ້ວນ", prefix: "MESH", namePrefix: "ເຫຼັກວາຍເມດ" },
  "ຕະປູ": { category: "ຕະປູ", unit: "ແກັດ", prefix: "NAIL" },
  "ໄມ້ອັດ": { category: "ໄມ້ອັດ", unit: "ແຜ່ນ", prefix: "PLY" },
  "ລວດ": { category: "ລວດ", unit: "ມ້ວນ", prefix: "WIRE" },
  "ໃບຕັດ": { category: "ອຸປະກອນ", unit: "ໃບ", prefix: "CUT" },
  "ໃບເຈຍ": { category: "ອຸປະກອນ", unit: "ໃບ", prefix: "GRD" },
  "ທູບຈອດ": { category: "ອຸປະກອນ", unit: "ຫໍ່", prefix: "WELD" },
  "ຜ້າຢາງ": { category: "ອຸປະກອນ", unit: "ຜືນ", prefix: "TARP" },
};

function toSkuPart(size: string): string {
  return size
    .replace(/\*/g, "x")
    .replace(/[()]/g, "")
    .replace(/[\s/]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function num(v: string | number): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function main() {
  const file = process.argv[2] ?? "Product_Price/Price.xlsx";
  const wb = XLSX.readFile(file);
  const rows: Row[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {
    header: 1,
    defval: "",
  });

  // เตรียมหมวด + หน่วยทั้งหมดที่ต้องใช้
  const catIds = new Map<string, string>();
  const unitIds = new Map<string, string>();
  const unitNames = new Set<string>(["ໂຕນ"]);
  for (const m of Object.values(CAT_MAP)) unitNames.add(m.unit);
  for (const name of unitNames) {
    const u = await prisma.unit.upsert({ where: { name }, update: {}, create: { name } });
    unitIds.set(name, u.id);
  }
  for (const m of Object.values(CAT_MAP)) {
    if (catIds.has(m.category)) continue;
    const c = await prisma.category.upsert({
      where: { name: m.category },
      update: {},
      create: { name: m.category },
    });
    catIds.set(m.category, c.id);
  }

  // ตาราง "ບວກຂື້ນ" ท้ายไฟล์: กลุ่มราคา/กก. — ใช้คำนวณแถวที่ไม่ได้กรอกราคาตรงๆ
  // (ย่อย = น้ำหนัก × ราคากลุ่ม ปัดขึ้น 500 กีบ, ส่งเงินสด/เครดิต = คูณตรง)
  const groups = new Map<
    number,
    { retail: number; wsCash: number; wsCredit: number }
  >();
  const markerIdx = rows.findIndex((r) => String(r[0]).trim() === "ບວກຂື້ນ");
  if (markerIdx >= 0) {
    for (let i = markerIdx + 1; i < rows.length; i++) {
      const g = Number(rows[i][2]);
      const retail = num(rows[i][3]);
      if (Number.isInteger(g) && g > 0 && retail !== null) {
        groups.set(g, {
          retail,
          wsCash: num(rows[i][4]) ?? retail,
          wsCredit: num(rows[i][5]) ?? retail,
        });
      }
    }
  }

  const seenSku = new Map<string, number>();
  let created = 0;
  let updated = 0;
  let computed = 0;
  let skipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const cat = String(r[0] ?? "").trim();
    const size = String(r[1] ?? "").trim();
    const map = CAT_MAP[cat];
    if (!map || !size) {
      if (cat && !/^\d+$/.test(cat) && cat !== "ບວກຂື້ນ" && size) skipped++;
      continue;
    }

    let retail = num(r[2]) ?? 0;
    let wsCash = num(r[3]); // ส่งเงินสด
    let wsCredit = num(r[4]); // ส่งเครดิต
    const project = num(r[5]); // โครงการ
    const weight = num(r[7]);
    const tonPrice = num(r[8]); // ราคา/ตันย่อย
    const barsPerTon = num(r[11]); // เส้น/ตัน

    // ไม่ได้กรอกราคา แต่มีน้ำหนัก + กลุ่มราคา → คำนวณจากตาราง ບວກຂື້ນ
    if (retail === 0 && weight !== null) {
      const group = groups.get(Number(r[9]));
      if (group) {
        retail = Math.ceil((weight * group.retail) / 500) * 500;
        wsCash = weight * group.wsCash;
        wsCredit = weight * group.wsCredit;
        computed++;
      }
    }

    // ชื่อ: ถ้าคอลัมน์ขนาดมีชื่อเต็มอยู่แล้ว (เช่น "ຕະປູເບີ 4") ใช้เลย ไม่งั้นต่อ prefix
    const name = size.startsWith(cat)
      ? size
      : `${map.namePrefix ?? cat} ${size}`.trim();

    // SKU ไม่ซ้ำ: ถ้าไฟล์มีรายการซ้ำ (เช่น คนละล็อต/ราคา) เติม -2, -3
    let sku = `${map.prefix}-${toSkuPart(size)}`;
    const dup = seenSku.get(sku) ?? 0;
    seenSku.set(sku, dup + 1);
    if (dup > 0) sku = `${sku}-${dup + 1}`;

    const dec = (v: number | null) =>
      v !== null ? new Prisma.Decimal(v.toFixed(2)) : null;
    const data = {
      name,
      categoryId: catIds.get(map.category)!,
      baseUnitId: unitIds.get(map.unit)!,
      sellPrice: new Prisma.Decimal(retail.toFixed(2)),
      priceWsCash: dec(wsCash),
      priceWsCredit: dec(wsCredit),
      priceProject: dec(project),
      weightPerUnit: weight !== null ? new Prisma.Decimal(weight.toFixed(4)) : null,
    };

    const existing = await prisma.product.findUnique({ where: { sku } });
    const product = existing
      ? await prisma.product.update({ where: { sku }, data })
      : await prisma.product.create({ data: { sku, ...data } });
    if (existing) updated++;
    else created++;

    // หน่วยขาย "ตัน" สำหรับเหล็กเส้นที่มีข้อมูลครบ
    if (tonPrice !== null && barsPerTon !== null) {
      await prisma.productUnit.upsert({
        where: {
          productId_unitId: { productId: product.id, unitId: unitIds.get("ໂຕນ")! },
        },
        update: {
          factor: new Prisma.Decimal(barsPerTon),
          sellPrice: new Prisma.Decimal(tonPrice.toFixed(2)),
        },
        create: {
          productId: product.id,
          unitId: unitIds.get("ໂຕນ")!,
          factor: new Prisma.Decimal(barsPerTon),
          sellPrice: new Prisma.Decimal(tonPrice.toFixed(2)),
        },
      });
    }
  }

  console.log(
    `สร้างใหม่: ${created} | อัปเดตราคา: ${updated} | คำนวณจากกลุ่มราคา/กก.: ${computed} | ข้าม: ${skipped}`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
