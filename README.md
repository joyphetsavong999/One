# ระบบขาย + สต็อก ร้านขายเหล็ก (ຮ້ານຂາຍເຫຼັກ)

ระบบ POS และจัดการสต็อกสำหรับร้านขายเหล็ก — UI 4 ภาษา (ລາວ · ไทย · 中文 · English, หน้า login เป็นภาษาลาวเสมอ) รองรับหลายหน่วยนับ (เส้น/มัด/ตัน),
หลายสกุลเงิน (LAK/THB/USD), ขายเชื่อพร้อมวงเงินเครดิต และพิมพ์เอกสาร A4 + ใบเสร็จ 80mm

## Tech stack

- **Next.js 16** (App Router) + React 19 + TypeScript — ໜ້າຈໍ + BFF
- **NestJS 11** (`api/`) — ຫຼັງບ້ານ (ຍ້າຍແລ້ວ: ຂົນສົ່ງ, HR, ບັນຊີ, ຈັດການສິດ, ຂໍ້ມູນຮ່ວມ, ຈັດຊື້, ສາງ, ຂາຍສົ່ງ, ຂາຍໜ້າຮ້ານ, ການຂາຍ), ຟັງແຕ່ `127.0.0.1:4000` — ເບິ່ງ [ADR 0002](docs/adr/0002-nestjs-backend.md)
- **PostgreSQL** (Supabase) + **Prisma 7**
- **Tailwind CSS v4 + shadcn/ui** — UI components อยู่ที่ `src/components/ui/`
- **NextAuth v5** — login ด้วย **รหัสพนักงาน** (เช่น `E-001`) + รหัสผ่าน (username เดิมยังใช้ได้ช่วงเปลี่ยนผ่าน);
  สิทธิ์เป็น **กลุ่มสิทธิ์ + สิทธิ์รายคน** ระดับ VIEW / EDIT / MANAGE ต่อแอป (OWNER เข้าได้ทุกแอป)

## เริ่มใช้งาน

```bash
npm install
npx prisma migrate deploy   # สร้างตารางตาม migrations
npx prisma db seed          # ผู้ใช้เริ่มต้น + หมวด/หน่วย + ตั้งค่าร้าน
npm run dev                 # โหมดพัฒนา (web :3000 + api :4000 พร้อมกัน)
```

ใช้งานจริงที่ร้าน (เร็วกว่า dev หลายเท่า):

```bash
npm run build && npm start
```

ຕ້ອງແລ່ນທັງ 2 process (web + api) — `npm start` ແລ່ນໃຫ້ທັງສອງ; ທີ່ຮ້ານແນະນຳໃຫ້ຄຸມດ້ວຍ PM2/systemd ເພື່ອໃຫ້ເປີດຄືນເອງ.

เครื่องอื่นในวง LAN เปิด `http://<IP เครื่องรัน>:3000` ได้เลย

ตั้งค่าใน `.env` (ไม่ commit): `DATABASE_URL` (pooler :6543), `DIRECT_URL` (session :5432 —
ใช้กับ migrate/backup), `AUTH_SECRET` (api ໃຊ້ຄ່າດຽວກັນ), `API_URL` (ຄ່າເລີ່ມຕົ້ນ `http://127.0.0.1:4000`), `API_PORT`

ผู้ใช้เริ่มต้นจาก seed: รหัสพนักงาน `E-000` (หรือ `admin`) / `admin123` — **เปลี่ยนรหัสก่อนใช้จริง**

## ແອັບ (ເລືອກຈາກໜ້າ launcher)

| ແອັບ | ເມນູ |
|---|---|
| ຂາຍໜ້າຮ້ານ `/retail` | POS (ຕ້ອງເປີດກະກ່ອນ), ປະຫວັດບິນ / ຮັບຄືນ / ຍົກເລີກ, ກະເງິນສົດ, ເອກະສານພິມ |
| ຂາຍສົ່ງ `/wholesale` | ໃບສະເໜີລາຄາ, ໃບສັ່ງຂາຍ (ຈອງສະຕັອກ, ອອກບິນເປັນງວດ), ລູກໜີ້ |
| ຈັດຊື້ `/purchasing` | ໃບສັ່ງຊື້ + ອະນຸມັດ, ໃບຂໍຊື້, ແນະນຳສັ່ງຊື້, ລາຄາຜູ້ສະໜອງ, ຜູ້ສະໜອງ |
| ຄຸ້ມຄອງສາງ `/warehouse` | ສະຕັອກ + ledger, ຮັບເຄື່ອງ (ບາງສ່ວນໄດ້), ນັບສະຕັອກ, ໃບຈັດເຄື່ອງ, ແຈ້ງເຕືອນ |
| ຂົນສົ່ງ `/delivery` | ງານລໍຖ້າສົ່ງ → ຈັດຖ້ຽວ, ຖ້ຽວສົ່ງ, ໜ້າຄົນຂັບ (ມືຖື + ຮູບຫຼັກຖານ), ລົດ + ຄ່າໃຊ້ຈ່າຍ |
| ບັນຊີ `/accounting` | ບັນທຶກປະຈຳວັນ (ອັດຕະໂນມັດ + ເອງ + ຍອດຍົກມາ), ຜັງບັນຊີ, ເງິນສົດ/ທະນາຄານ, ເຈົ້າໜີ້, ຄ່າໃຊ້ຈ່າຍ, ງົບການເງິນ, ປິດງວດ |
| HR `/hr` | ລົງເວລາ, ລາພັກ, ພະນັກງານ, ພະແນກ, ເງິນເດືອນ |
| ຜູ້ບໍລິຫານ `/exec` | Dashboard + ພາບລວມທຸກແອັບ, ລາຍງານ |
| ຂໍ້ມູນຮ່ວມ `/master` | ສິນຄ້າ, ລູກຄ້າ, ຕັ້ງຄ່າ |
| ຈັດການສິດ `/access` | ກຸ່ມສິດ, ຜູ້ໃຊ້, ສິດລາຍຄົນ, ປ່ຽນລະຫັດຜ່ານ, ປະຫວັດ login, audit log |
| ຄູ່ມື `/manual` | ຄູ່ມືທຸກແອັບ (ທຸກຄົນເປີດໄດ້) — ປຸ່ມ "?" ໃນ header ເປີດຄູ່ມືຂອງແອັບນັ້ນ |

ສິດ: ລະດັບຕໍ່ແອັບ ເບິ່ງ / ແກ້ໄຂ / ຈັດການ ຈາກກຸ່ມສິດ + ສິດລາຍຄົນ (ຕັ້ງໃນແອັບຈັດການສິດ, ສະເພາະເຈົ້າຂອງຮ້ານແກ້ໄດ້).

การกันสิทธิ์มี 3 ชั้น: route guard ใน `src/proxy.ts` → เมนู/แอปซ่อนตามสิทธิ์ (`src/core/apps.ts`)
→ ทุก server action เช็ค `requireApp()` / `requirePermission()` ซ้ำ (`src/core/access/guard.ts`).
สิทธิ์อ่านใหม่จาก DB ทุก request — ถอนสิทธิ์ / ปิดบัญชี / ลาออก / บังคับออก มีผลทันที

## งานประจำ

**อัปเดตราคาสินค้า** — แก้ไฟล์ `Product_Price/Price.xlsx` แล้วรัน:

```bash
npx tsx scripts/import-prices.ts
```

จับคู่ตาม SKU อัปเดตเฉพาะราคา 4 ระดับ + น้ำหนัก (ไม่แตะสต็อก/ประวัติขาย)
แถวที่ไม่กรอกราคาแต่มีน้ำหนัก+กลุ่ม จะคำนวณจากตาราง ບວກຂື້ນ ให้อัตโนมัติ

**สำรองข้อมูล** — Task Scheduler รัน `scripts/backup-db.ps1` ทุกคืน 21:00
เก็บ 30 ชุดล่าสุดที่ `backups/` (กู้คืนด้วย `pg_restore`) — ควรก๊อปออกนอกเครื่องเป็นระยะ

**พิมพ์เอกสาร** — จากหน้าประวัติขาย: บิลขาย / ใบส่งของ (ไม่มีราคา) / ใบเสนอราคา (A4)
และใบเสร็จย่อ 80mm — เค้าโครงอยู่ที่ `src/modules/sales/components/print/` config ต่อชนิดใน `src/modules/sales/lib/print.ts`

## โครงสร้างสำคัญ

```
api/src/<app>/      NestJS: controller (@RequireApp) + service — ຫຼັງບ້ານຂອງແອັບທີ່ຍ້າຍແລ້ວ (delivery, hr, accounting, access, master, purchasing, warehouse, wholesale, retail, sales)
packages/domain/    ໂຄດຮ່ວມ web + api: Prisma client, ສິດ, audit, notify, ລົງບັນຊີ, read model
src/app/            routing ເທົ່ານັ້ນ: (app) ໜ້າໃນລະບົບ, (print) ໜ້າພິມ, (auth) login, api
src/modules/<app>/  ໂຄດຂອງແຕ່ລະແອັບ: actions/ (server actions, ກວດ requireApp ທຸກຕົວ), queries/ (ອ່ານຂໍ້ມູນໃຫ້ page),
                    components/, lib/ (+ test), server.ts (API ຝັ່ງ server ໃຫ້ module ອື່ນ ເຊັ່ນ warehouse.moveStock)
                    sales = domain ຮ່ວມຂອງການຂາຍ (ໃຊ້ໂດຍ retail + wholesale)
src/core/           ໃຊ້ຮ່ວມ: auth/, access/ (ສິດ + guard), db/ (prisma), i18n/ (4 ພາສາ), apps.ts (11 ແອັບ),
                    audit.ts, notify.ts, settings, currency, codes
src/components/     ui/ (shadcn), shell/ (header, sidebar), shared/ (product-picker…)
prisma/schema/      schema ແຍກຕາມ domain (*.prisma) · prisma/migrations · prisma/seed/
scripts/            import-prices, e2e (ຂາຍ→ບັນຊີ→ຂົນສົ່ງ→HR), backup
docs/               ເອກະສານອອກແບບ + adr/
```

หลักการข้อมูล: สต็อกเป็น **append-only ledger** (`stock_movements`) — `stockQty` เป็น cache,
ราคา/ต้นทุน **snapshot ลงบิล** ณ วันขาย, เงินใช้ `Decimal` ทั้งหมด

ກົດການ import (ESLint ບັງຄັບ): `app → modules → core`. module ໜຶ່ງໃຊ້ module ອື່ນໄດ້ຜ່ານ
`index.ts`, `server.ts` ຫຼື `actions/` ຂອງມັນເທົ່ານັ້ນ — ເບິ່ງ [docs/adr/0001-module-structure.md](docs/adr/0001-module-structure.md)
