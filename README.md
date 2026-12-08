# ระบบขาย + สต็อก ร้านขายเหล็ก (ຮ້ານຂາຍເຫຼັກ)

ระบบ POS และจัดการสต็อกสำหรับร้านขายเหล็ก — UI 4 ภาษา (ລາວ · ไทย · 中文 · English, หน้า login เป็นภาษาลาวเสมอ) รองรับหลายหน่วยนับ (เส้น/มัด/ตัน),
หลายสกุลเงิน (LAK/THB/USD), ขายเชื่อพร้อมวงเงินเครดิต และพิมพ์เอกสาร A4 + ใบเสร็จ 80mm

## Tech stack

- **Next.js 16** (App Router) + React 19 + TypeScript
- **PostgreSQL** (Supabase) + **Prisma 7**
- **Tailwind CSS v4 + shadcn/ui** — UI components อยู่ที่ `src/components/ui/`
- **NextAuth v5** — login ด้วย **รหัสพนักงาน** (เช่น `E-001`) + รหัสผ่าน (username เดิมยังใช้ได้ช่วงเปลี่ยนผ่าน);
  สิทธิ์เป็น **กลุ่มสิทธิ์ + สิทธิ์รายคน** ระดับ VIEW / EDIT / MANAGE ต่อแอป (OWNER เข้าได้ทุกแอป)

## เริ่มใช้งาน

```bash
npm install
npx prisma migrate deploy   # สร้างตารางตาม migrations
npx prisma db seed          # ผู้ใช้เริ่มต้น + หมวด/หน่วย + ตั้งค่าร้าน
npm run dev                 # โหมดพัฒนา
```

ใช้งานจริงที่ร้าน (เร็วกว่า dev หลายเท่า):

```bash
npm run build && npm start
```

เครื่องอื่นในวง LAN เปิด `http://<IP เครื่องรัน>:3000` ได้เลย

ตั้งค่าใน `.env` (ไม่ commit): `DATABASE_URL` (pooler :6543), `DIRECT_URL` (session :5432 —
ใช้กับ migrate/backup), `AUTH_SECRET`

ผู้ใช้เริ่มต้นจาก seed: รหัสพนักงาน `E-000` (หรือ `admin`) / `admin123` — **เปลี่ยนรหัสก่อนใช้จริง**

## เมนูหลัก

| เมนู | ทำอะไร | สิทธิ์ |
|---|---|---|
| ໜ້າຂາຍ (POS) | ขาย สแกนบาร์โค้ด เลือกหน่วย จ่ายสด/โอน/เชื่อ 3 สกุลเงิน | ทุกคน |
| ສິນຄ້າ / ສະຕັອກ | จัดการสินค้า+หมวด+หน่วย / ดู ledger + ปรับปรุงสต็อก | ดูได้ทุกคน แก้ OWNER+ADMIN |
| ຮັບເຄື່ອງເຂົ້າ | ใบรับของ คิดต้นทุนเฉลี่ยอัตโนมัติ | OWNER+ADMIN |
| ປະຫວັດການຂາຍ | ดูบิล พิมพ์เอกสาร รับคืนสินค้า ยกเลิกบิล | ยกเลิก/รับคืน OWNER+ADMIN |
| ໃບສະເໜີລາຄາ | สร้างใบเสนอ → พิมพ์ → แปลงเป็นบิลขายใน POS | ทุกคน |
| ລູກໜີ້ | ลูกหนี้จัดกลุ่ม + อายุหนี้ + รับชำระบางส่วน | ทุกคน |
| ຄ່າໃຊ້ຈ່າຍ | บันทึกค่าใช้จ่ายร้าน (หักเป็นกำไรสุทธิในรายงาน) | OWNER+ADMIN |
| ລາຍງານ | ยอดขายรายวัน/เดือน สินค้าขายดี กำไร (ต้นทุน/กำไรเห็นเฉพาะ OWNER) | OWNER+ADMIN |
| ຜູ້ໃຊ້ງານ | จัดการบัญชีพนักงาน | OWNER |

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
src/app/            routing ເທົ່ານັ້ນ: (app) ໜ້າໃນລະບົບ, (print) ໜ້າພິມ, (auth) login, api
src/modules/<app>/  ໂຄດຂອງແຕ່ລະແອັບ: actions/ (server actions, ກວດ requireApp ທຸກຕົວ), queries/ (ອ່ານຂໍ້ມູນໃຫ້ page),
                    components/, lib/ (+ test), server.ts (API ຝັ່ງ server ໃຫ້ module ອື່ນ ເຊັ່ນ warehouse.moveStock)
                    sales = domain ຮ່ວມຂອງການຂາຍ (ໃຊ້ໂດຍ retail + wholesale)
src/core/           ໃຊ້ຮ່ວມ: auth/, access/ (ສິດ + guard), db/ (prisma), i18n/ (4 ພາສາ), apps.ts (11 ແອັບ),
                    audit.ts, notify.ts, settings, currency, codes
src/components/     ui/ (shadcn), shell/ (header, sidebar), shared/ (product-picker…)
prisma/schema/      schema ແຍກຕາມ domain (*.prisma) · prisma/migrations · prisma/seed/
scripts/            import-prices, e2e, backup
docs/               ເອກະສານອອກແບບ + adr/
```

หลักการข้อมูล: สต็อกเป็น **append-only ledger** (`stock_movements`) — `stockQty` เป็น cache,
ราคา/ต้นทุน **snapshot ลงบิล** ณ วันขาย, เงินใช้ `Decimal` ทั้งหมด

ກົດການ import (ESLint ບັງຄັບ): `app → modules → core`. module ໜຶ່ງໃຊ້ module ອື່ນໄດ້ຜ່ານ
`index.ts`, `server.ts` ຫຼື `actions/` ຂອງມັນເທົ່ານັ້ນ — ເບິ່ງ [docs/adr/0001-module-structure.md](docs/adr/0001-module-structure.md)
