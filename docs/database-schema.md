# Database Schema — ระบบขาย + สต็อก ร้านขายเหล็ก

> ออกแบบสำหรับ PostgreSQL + Prisma ORM
> อัปเดตล่าสุด: 2026-07-11

## หลักการออกแบบ

1. **Stock Ledger (append-only)** — ไม่แก้ตัวเลขสต็อกตรงๆ ทุกการเคลื่อนไหว (รับเข้า/ขายออก/ปรับปรุง) บันทึกเป็นรายการใน `stock_movements` เสมอ ตรวจสอบย้อนหลังได้ 100% ส่วน `products.stockQty` เป็นค่า cache ไว้แสดงผลเร็ว (อัปเดตใน transaction เดียวกัน)
2. **หน่วยนับหลายแบบ (Unit Conversion)** — เหล็กขายได้ทั้ง เส้น / มัด / กิโล / แผ่น / เมตร แต่ละสินค้ามี "หน่วยฐาน" 1 หน่วย และแปลงหน่วยอื่นผ่านตาราง `product_units` (เช่น เหล็กเส้น 12มม. หน่วยฐาน = เส้น, 1 มัด = 10 เส้น) สต็อกเก็บเป็นหน่วยฐานเสมอ
3. **Decimal ไม่ใช่ Float** — ราคา น้ำหนัก จำนวน ใช้ `Decimal` ทั้งหมด ป้องกันค่าคลาดเคลื่อน
4. **ลูกหนี้/เครดิต** — ร้านเหล็กขายเชื่อให้ผู้รับเหมาบ่อย จึงแยกตาราง `payments` ออกจาก `sales` รองรับจ่ายบางส่วน/หลายงวด
5. **ราคาไม่คงที่** — ราคาเหล็กขึ้นลงตามตลาด ราคาใน `sale_items` / `purchase_items` เก็บค่า ณ วันที่ทำรายการเสมอ ไม่อ้างอิงราคาปัจจุบันของสินค้า

## แผนภาพความสัมพันธ์ (ER Overview)

```
users ──┬──< sales ──< sale_items >── products >── categories
        │      │                          │
        │      └──< payments              ├──< product_units >── units
        │                                 │
        ├──< purchases ──< purchase_items ┤
        │        │                        │
        │     suppliers                   └──< stock_movements
        │
customers ──< sales
```

## Prisma Schema

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ───────────────────────── ผู้ใช้งาน ─────────────────────────

enum Role {
  OWNER // เจ้าของร้าน — เห็นทุกอย่าง รวมต้นทุน/กำไร
  ADMIN // ผู้จัดการ — จัดการสินค้า รับของ ดูรายงาน
  STAFF // พนักงานขาย — ขาย เช็กสต็อก
}

model User {
  id           String   @id @default(cuid())
  username     String   @unique
  passwordHash String
  name         String
  role         Role     @default(STAFF)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  sales          Sale[]
  purchases      Purchase[]
  payments       Payment[]
  stockMovements StockMovement[]

  @@map("users")
}

// ───────────────────────── สินค้า & หน่วยนับ ─────────────────────────

model Category {
  id       String    @id @default(cuid())
  name     String    @unique // เหล็กเส้น, เหล็กกล่อง, เหล็กแผ่น, ท่อ, ลวด, อุปกรณ์
  products Product[]

  @@map("categories")
}

model Unit {
  id           String        @id @default(cuid())
  name         String        @unique // เส้น, มัด, กก., แผ่น, เมตร, ม้วน, ตัว
  productUnits ProductUnit[]
  baseProducts Product[]     @relation("BaseUnit")

  @@map("units")
}

model Product {
  id         String  @id @default(cuid())
  sku        String  @unique // รหัสสินค้า เช่น RB12-SD40
  barcode    String? @unique
  name       String // เหล็กเส้นข้ออ้อย 12มม. SD40 ยาว 10ม.
  categoryId String
  baseUnitId String // หน่วยฐานที่ใช้เก็บสต็อก

  weightPerUnit Decimal? @db.Decimal(12, 4) // น้ำหนักต่อหน่วยฐาน (กก.) เช่น เส้นละ 8.88 กก.
  costPrice     Decimal  @default(0) @db.Decimal(14, 2) // ต้นทุนเฉลี่ย/หน่วยฐาน (คำนวณจากการรับเข้า)
  sellPrice     Decimal  @default(0) @db.Decimal(14, 2) // ราคาขายปัจจุบัน/หน่วยฐาน

  stockQty Decimal @default(0) @db.Decimal(14, 4) // สต็อกปัจจุบัน (หน่วยฐาน) — cache จาก ledger
  minStock Decimal @default(0) @db.Decimal(14, 4) // จุดสั่งซื้อ — แจ้งเตือนเมื่อต่ำกว่า

  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  category       Category        @relation(fields: [categoryId], references: [id])
  baseUnit       Unit            @relation("BaseUnit", fields: [baseUnitId], references: [id])
  units          ProductUnit[]
  saleItems      SaleItem[]
  purchaseItems  PurchaseItem[]
  stockMovements StockMovement[]

  @@index([categoryId])
  @@index([name])
  @@map("products")
}

// หน่วยขายเพิ่มเติมของสินค้า + อัตราแปลงเป็นหน่วยฐาน
// เช่น เหล็กเส้น 12มม. (ฐาน = เส้น): { unit: มัด, factor: 10, sellPrice: 1750 }
model ProductUnit {
  id        String  @id @default(cuid())
  productId String
  unitId    String
  factor    Decimal @db.Decimal(12, 4) // 1 หน่วยนี้ = factor × หน่วยฐาน
  sellPrice Decimal @db.Decimal(14, 2) // ราคาขายของหน่วยนี้
  barcode   String? @unique

  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  unit    Unit    @relation(fields: [unitId], references: [id])

  @@unique([productId, unitId])
  @@map("product_units")
}

// ───────────────────────── คู่ค้า ─────────────────────────

model Supplier {
  id        String     @id @default(cuid())
  name      String
  phone     String?
  address   String?
  note      String?
  isActive  Boolean    @default(true)
  purchases Purchase[]

  @@map("suppliers")
}

model Customer {
  id          String  @id @default(cuid())
  name        String
  phone       String?
  address     String?
  taxId       String? // เลขผู้เสียภาษี (ออกใบกำกับ)
  creditLimit Decimal @default(0) @db.Decimal(14, 2) // วงเงินเครดิต (0 = สดเท่านั้น)
  note        String?
  isActive    Boolean @default(true)
  sales       Sale[]

  @@index([phone])
  @@map("customers")
}

// ───────────────────────── รับสินค้าเข้า ─────────────────────────

enum PurchaseStatus {
  DRAFT     // ร่าง/สั่งแล้วยังไม่รับของ
  RECEIVED  // รับของแล้ว (ตัดเข้าสต็อก)
  CANCELLED
}

model Purchase {
  id         String         @id @default(cuid())
  code       String         @unique // PO-20260711-001
  supplierId String
  userId     String
  status     PurchaseStatus @default(DRAFT)
  totalCost  Decimal        @default(0) @db.Decimal(14, 2)
  note       String?
  receivedAt DateTime?
  createdAt  DateTime       @default(now())

  supplier Supplier       @relation(fields: [supplierId], references: [id])
  user     User           @relation(fields: [userId], references: [id])
  items    PurchaseItem[]

  @@index([createdAt])
  @@map("purchases")
}

model PurchaseItem {
  id         String  @id @default(cuid())
  purchaseId String
  productId  String
  unitName   String // ชื่อหน่วย ณ วันที่ซื้อ (snapshot)
  qty        Decimal @db.Decimal(14, 4) // จำนวนตามหน่วยที่ซื้อ
  qtyBase    Decimal @db.Decimal(14, 4) // แปลงเป็นหน่วยฐานแล้ว
  unitCost   Decimal @db.Decimal(14, 2) // ต้นทุน/หน่วยที่ซื้อ
  totalCost  Decimal @db.Decimal(14, 2)

  purchase Purchase @relation(fields: [purchaseId], references: [id], onDelete: Cascade)
  product  Product  @relation(fields: [productId], references: [id])

  @@map("purchase_items")
}

// ───────────────────────── การขาย ─────────────────────────

enum SaleStatus {
  COMPLETED
  CANCELLED // ยกเลิก — สร้าง movement คืนสต็อกอัตโนมัติ
}

enum PaymentStatus {
  PAID    // จ่ายครบ
  PARTIAL // จ่ายบางส่วน (ลูกหนี้)
  UNPAID  // ค้างทั้งหมด (ลูกหนี้)
}

model Sale {
  id            String        @id @default(cuid())
  code          String        @unique // INV-20260711-001
  customerId    String? // null = ลูกค้าทั่วไป (ขายสดหน้าร้าน)
  userId        String
  status        SaleStatus    @default(COMPLETED)
  paymentStatus PaymentStatus @default(PAID)

  subtotal   Decimal @db.Decimal(14, 2)
  discount   Decimal @default(0) @db.Decimal(14, 2)
  total      Decimal @db.Decimal(14, 2)
  paidAmount Decimal @default(0) @db.Decimal(14, 2) // รวมยอดที่จ่ายแล้ว (cache จาก payments)

  note      String?
  createdAt DateTime @default(now())

  customer Customer?  @relation(fields: [customerId], references: [id])
  user     User       @relation(fields: [userId], references: [id])
  items    SaleItem[]
  payments Payment[]

  @@index([createdAt])
  @@index([customerId, paymentStatus]) // หน้ารายงานลูกหนี้
  @@map("sales")
}

model SaleItem {
  id        String  @id @default(cuid())
  saleId    String
  productId String
  unitName  String // ชื่อหน่วย ณ วันที่ขาย (snapshot)
  qty       Decimal @db.Decimal(14, 4) // จำนวนตามหน่วยที่ขาย
  qtyBase   Decimal @db.Decimal(14, 4) // แปลงเป็นหน่วยฐานแล้ว (ใช้ตัดสต็อก)
  unitPrice Decimal @db.Decimal(14, 2) // ราคาขายจริง ณ วันขาย (แก้หน้างานได้)
  costBase  Decimal @db.Decimal(14, 2) // ต้นทุนเฉลี่ย/หน่วยฐาน ณ วันขาย (คำนวณกำไร)
  total     Decimal @db.Decimal(14, 2)

  sale    Sale    @relation(fields: [saleId], references: [id], onDelete: Cascade)
  product Product @relation(fields: [productId], references: [id])

  @@map("sale_items")
}

enum PaymentMethod {
  CASH
  TRANSFER
  OTHER
}

model Payment {
  id     String        @id @default(cuid())
  saleId String
  userId String
  method PaymentMethod
  amount Decimal       @db.Decimal(14, 2)
  paidAt DateTime      @default(now())
  note   String?

  sale Sale @relation(fields: [saleId], references: [id])
  user User @relation(fields: [userId], references: [id])

  @@index([saleId])
  @@map("payments")
}

// ───────────────────────── Stock Ledger ─────────────────────────

enum MovementType {
  PURCHASE // รับเข้าจากการซื้อ (+)
  SALE     // ขายออก (−)
  RETURN   // รับคืนจากลูกค้า / คืนผู้ขาย (±)
  ADJUST   // ปรับปรุงจากการนับสต็อก (±)
}

model StockMovement {
  id        String       @id @default(cuid())
  productId String
  userId    String
  type      MovementType
  qtyBase   Decimal      @db.Decimal(14, 4) // + เข้า / − ออก (หน่วยฐานเสมอ)
  balance   Decimal      @db.Decimal(14, 4) // ยอดคงเหลือหลังรายการนี้
  refType   String? // "sale" | "purchase" | null
  refId     String? // id ของบิลที่เกี่ยวข้อง
  note      String?
  createdAt DateTime     @default(now())

  product Product @relation(fields: [productId], references: [id])
  user    User    @relation(fields: [userId], references: [id])

  @@index([productId, createdAt]) // ดูประวัติสต็อกรายสินค้า
  @@map("stock_movements")
}
```

## Flow หลักของระบบ

### ขายสินค้า (transaction เดียว)
1. สร้าง `Sale` + `SaleItem` (แปลง qty → qtyBase, snapshot ราคา/ต้นทุน)
2. สร้าง `StockMovement` type `SALE` (qtyBase ติดลบ) ต่อรายการสินค้า
3. อัปเดต `Product.stockQty` ลดลง
4. ถ้าจ่ายเงิน → สร้าง `Payment` + อัปเดต `paidAmount`/`paymentStatus`

### รับสินค้าเข้า
1. สร้าง `Purchase` + `PurchaseItem` (status `RECEIVED`)
2. สร้าง `StockMovement` type `PURCHASE` (qtyBase บวก)
3. อัปเดต `Product.stockQty` เพิ่ม + คำนวณ `costPrice` ใหม่แบบถัวเฉลี่ยถ่วงน้ำหนัก (moving average)

### ปรับสต็อก (นับของจริง)
1. ผู้ใช้กรอกยอดนับจริง → ระบบคำนวณส่วนต่าง
2. สร้าง `StockMovement` type `ADJUST` + อัปเดต `stockQty`

## รายงานที่ schema นี้รองรับ

- ยอดขายรายวัน/เดือน + กำไรขั้นต้น (จาก `costBase` ใน sale_items)
- สินค้าใกล้หมด (`stockQty < minStock`)
- ลูกหนี้ค้างชำระ รายลูกค้า (`paymentStatus != PAID`)
- ประวัติเคลื่อนไหวสต็อกรายสินค้า (stock card)
- สินค้าขายดี / ไม่เคลื่อนไหว

---

## ส่วนที่เพิ่มหลังออกแบบครั้งแรก (อัปเดต 2026-07-14)

> Schema จริงล่าสุดดูที่ `prisma/schema/*.prisma` (แยกไฟล์ตาม domain) — ส่วนนี้สรุปเฉพาะที่เพิ่มจากเอกสารข้างบน

### ฟิลด์ที่เพิ่มในตารางเดิม

| ตาราง | ฟิลด์ | เหตุผล |
|---|---|---|
| `sales` | `customerName` | ชื่อลูกค้าพิมพ์เอง (ลูกค้าจรที่ไม่อยู่ในระบบ) — พิมพ์ลงบิล |
| `sales` | `shipAddress, shipPhone, transport, vehicleNo` | ข้อมูลจัดส่ง — พิมพ์ลงบิลขาย/ใบส่งของ |
| `sale_items` | `returnedQty` | จำนวนที่รับคืนแล้ว (รับคืนบางส่วนได้ ไม่ต้องยกเลิกทั้งบิล) |
| `products` | `priceWsCash, priceWsCredit, priceProject` | ราคา 3 ระดับเพิ่มจากขายย่อย (ต่อหน่วยฐาน) |
| `customers` | `priceTier` | ระดับราคาของลูกค้า — POS เลือกราคาให้อัตโนมัติ |

### enum ใหม่

- `PriceTier`: `RETAIL / WHOLESALE_CASH / WHOLESALE_CREDIT / PROJECT`
- `QuoteStatus`: `OPEN / ACCEPTED / CANCELLED`

### ตารางใหม่

**`quotations` + `quotation_items`** — ใบเสนอราคาก่อนขายจริง ไม่แตะสต็อก
เก็บ `unitId` ไว้ใช้ตอนแปลงเป็นบิล (เปิดใน POS ผ่าน `/pos?quote=<id>`)
เมื่อขายสำเร็จ status → `ACCEPTED` + ผูก `saleId`

**`expenses`** — ค่าใช้จ่ายร้าน (ค่าขนส่ง/แรงงาน/ไฟ/เช่า/อื่นๆ)
รายงานใช้คิดกำไรสุทธิ = กำไรขั้นต้น − ค่าใช้จ่ายในช่วง

### กติกาเพิ่มเติม

- **รับคืนบางส่วน**: คืนสต็อกตามสัดส่วน `qtyBase` + movement `RETURN` + ลดยอดบิล
  ถ้าจ่ายไว้เกินยอดใหม่ → บันทึก payment ติดลบ (เงินคืนลูกค้า)
- **ราคาระดับอื่นของหน่วยขายเพิ่ม** (มัด/ตัน) = ราคาฐานของระดับนั้น × factor
  (ราคาขายย่อยของหน่วยยังใช้ค่าที่ตั้งใน `product_units.sellPrice` ตรงๆ)
- **นำเข้าราคา**: `scripts/import-prices.ts` อ่าน `Product_Price/Price.xlsx`
  upsert ตาม SKU — แถวที่ไม่กรอกราคาแต่มีน้ำหนัก+เลขกลุ่ม คำนวณจากตาราง ບວກຂື້ນ
  (ย่อย = น้ำหนัก × ราคา/กก. ปัดขึ้น 500 กีบ)

## ໂຄງສ້າງສິດ, ພະນັກງານ, audit log, ແຈ້ງເຕືອນ (ໄລຍະ 0b-3, 2026-12-08)

> migration `20261208150000_access_hr_audit_notifications` · schema: `prisma/schema/{access,hr,system}.prisma`

| ຕາຕະລາງ | ໜ້າທີ່ |
|---|---|
| `employees`, `departments` | ພະນັກງານ (ລະຫັດ `E-000`… ໃຊ້ login), ພະແນກ. `users.employeeId` ຜູກ 1:1 |
| `users.tokenVersion` | ເພີ່ມ 1 = ບັງຄັບອອກຈາກລະບົບ |
| `access_roles` + `access_role_apps` + `access_role_permissions` | ກຸ່ມສິດ: ລະດັບຕໍ່ແອັບ (`VIEW`/`EDIT`/`MANAGE`) + ສິດການກະທຳພິເສດ |
| `user_access_roles` | user ↔ ກຸ່ມສິດ (ຫຼາຍກຸ່ມໄດ້) |
| `user_app_access`, `user_permissions` | ສິດລາຍຄົນ (ເພີ່ມ/ຖອນ ເທິງສິດຂອງກຸ່ມ) |
| `login_logs` | ປະຫວັດການເຂົ້າລະບົບ (ສຳເລັດ/ລົ້ມເຫຼວ, IP) |
| `audit_logs` | ໃຜເຮັດຫຍັງເມື່ອໃດ ສຳລັບການກະທຳສຳຄັນ |
| `notifications` | ແຈ້ງເຕືອນລາຍຄົນ ແຍກຕາມແອັບ |

**ການຍ້າຍຂໍ້ມູນເດີມ** (ຢູ່ໃນ migration ດຽວກັນ, ສິດເທົ່າເກົ່າທຸກຄົນ):
- user ທຸກຄົນໄດ້ລະຫັດພະນັກງານ: OWNER ຄົນທຳອິດ = `E-000`, ຄົນອື່ນຕາມວັນທີສ້າງ.
- ສ້າງກຸ່ມ "ຜູ້ຈັດການ" (ຈາກ ADMIN: MANAGE ທຸກແອັບ ຍົກເວັ້ນຈັດການສິດ) ແລະ "ພະນັກງານຂາຍ"
  (ຈາກ STAFF: retail/wholesale/master = EDIT, warehouse/exec/manual = VIEW) ແລ້ວຜູກ user ເດີມເຂົ້າກຸ່ມ.
- OWNER ບໍ່ມີກຸ່ມ — ເຂົ້າໄດ້ທຸກແອັບສະເໝີ.

## ໄລຍະ 1–5: ຂາຍ / ຈັດຊື້ / ສາງ, ບັນຊີຄູ່, ຂົນສົ່ງ, HR (2026-12-09 – 2026-12-10)

| migration | schema | ຕາຕະລາງ / ຟິລດ໌ |
|---|---|---|
| `20261209090000_sale_channel_cash_shifts` | sales | `sales.channel` (RETAIL/WHOLESALE), `cash_shifts`, `sales.shiftId` |
| `20261209100000_sales_orders` | sales | `sales_orders`, `sales_order_items` (ຈອງສະຕັອກ), `sales.salesOrderId` |
| `20261209110000_purchasing_flow` | purchasing | `PurchaseStatus` ເພີ່ມ PENDING_APPROVAL/ORDERED/PARTIAL, `purchase_requests`, `supplier_prices`, `purchase_items.qtyReceived` |
| `20261209120000_stock_counts` | warehouse | `stock_counts`, `stock_count_items` |
| `20261209130000_accounting` | accounting | `accounts` (ຜັງບັນຊີ + ບັນຊີລະບົບ `acc_<code>`), `fiscal_periods`, `journal_entries`, `journal_lines`, `supplier_payments`, `expenses.accountId/method` |
| `20261210090000_delivery` | delivery | `vehicles`, `vehicle_costs`, `delivery_trips`, `delivery_stops`, `delivery_proofs` (ຮູບເກັບໃນ DB) |
| `20261210100000_hr` | hr | `employees.baseSalary`, `attendance`, `leave_requests`, `payroll_runs`, `payslips` |
| `20261210110000_held_bills` | sales | `held_bills` (ບິນທີ່ພັກໄວ້ໃນ POS — ບໍ່ຈອງສະຕັອກ, ບໍ່ລົງບັນຊີ) |
| `20261210120000_sale_returns` | sales | `sale_returns`, `sale_return_items`, enum `ReturnReason` (ໃບຮັບຄືນ RT- ພ້ອມເຫດຜົນ, ຂອງເສຍບໍ່ກັບສະຕັອກ) |
| `20261210130000_sale_change_tendered` | sales | `sales.changeLak`, `payments.tendered` (ເງິນທອນ + ຍອດທີ່ຮັບແທ້ ສຳລັບພິມໃບບິນ — ບໍ່ກະທົບບັນຊີ) |

### ບັນຊີຄູ່ (ລົງອັດຕະໂນມັດ)
- ທຸກລາຍການຜ່ານ `postJournal()` ໃນ `modules/accounting/server.ts`: ກວດ Dr = Cr ແລະງວດທີ່ປິດ, ເອີ້ນໃນ transaction ດຽວກັນກັບເຫດການ.
- ລະຫັດບັນຊີລະບົບຢູ່ `modules/accounting/lib/accounts.ts` (`ACC`), ຕົວສ້າງແຖວບັນຊີ (pure + test) ຢູ່ `lib/journal.ts`.

| ເຫດການ | `refType` | Dr | Cr |
|---|---|---|---|
| ຂາຍ | sale | ເງິນສົດ 1101 / ທະນາຄານ 1102 / ລູກໜີ້ 1201 · ຕົ້ນທຶນຂາຍ 5101 | ລາຍຮັບ 4101 · ສິນຄ້າ 1301 |
| ຮັບຊຳລະ | sale | ເງິນສົດ / ທະນາຄານ | ລູກໜີ້ |
| ຮັບຄືນ / ຍົກເລີກ | sale | ກັບຝັ່ງຂອງການຂາຍ (ສ່ວນທີ່ກ່ຽວຂ້ອງ) | |
| ຮັບເຄື່ອງ | purchase | ສິນຄ້າ 1301 | ເຈົ້າໜີ້ 2101 |
| ຈ່າຍຜູ້ສະໜອງ | supplierPayment | ເຈົ້າໜີ້ | ເງິນສົດ / ທະນາຄານ |
| ປັບ / ນັບສະຕັອກ | stock | ສິນຄ້າ ↔ ສະຕັອກຂາດເກີນ 5201 | |
| ເງິນສົດຂາດ/ເກີນ (ປິດກະ) | shift | ເງິນສົດ ↔ 5202 | |
| ຄ່າໃຊ້ຈ່າຍ | expense | ບັນຊີຄ່າໃຊ້ຈ່າຍ | ເງິນສົດ / ທະນາຄານ |
| ຄ່າລົດ | vehicleCost | ຄ່າຂົນສົ່ງ 5301 | ເງິນສົດ / ທະນາຄານ |
| ອະນຸມັດເງິນເດືອນ | payroll | ເງິນເດືອນ 5401 | ເງິນເດືອນຄ້າງຈ່າຍ 2201 |
| ຈ່າຍເງິນເດືອນ | payroll | ເງິນເດືອນຄ້າງຈ່າຍ 2201 | ເງິນສົດ / ທະນາຄານ |
| ຍອດຍົກມາ (ຄັ້ງດຽວ) | — (`source` OPENING) | ເງິນສົດ, ທະນາຄານ, ລູກໜີ້, ສິນຄ້າ | ເຈົ້າໜີ້, ທຶນເປີດບັນຊີ 3101 |

- ແກ້ / ລຶບ = ລົງລາຍການກັບ (`reversalOfId`) ບໍ່ລຶບປະຫວັດ. ຂໍ້ມູນກ່ອນເລີ່ມໃຊ້ບັນຊີ ບໍ່ລົງຍ້ອນຫຼັງ — ໃຊ້ຍອດຍົກມາແທນ.
- e2e (`scripts/e2e.ts`) ກວດວ່າທຸກລາຍການ Dr = Cr ແລະງົບທົດລອງທັງລະບົບສົມດຸນ.

### ຂົນສົ່ງ ແລະ HR
- 1 ຈຸດສົ່ງ = 1 ບິນ. ບິນຢູ່ໃນ "ງານລໍຖ້າສົ່ງ" ເມື່ອ `deliveryStatus = PENDING` ແລະບໍ່ມີຈຸດສົ່ງ PENDING ໃນຖ້ຽວທີ່ PLANNED/IN_PROGRESS.
  ສົ່ງບໍ່ສຳເລັດ / ຍົກເລີກຖ້ຽວ → ຈຸດເປັນ FAILED ແລະບິນກັບຄືນຄິວ.
- ພະນັກງານໃໝ່ຈາກ HR ໄດ້ `users` ທີ່ມີລະຫັດຜ່ານສຸ່ມ (ເຂົ້າບໍ່ໄດ້ຈົນກວ່າເຈົ້າຂອງຮ້ານຕັ້ງໃນແອັບຈັດການສິດ).
- `attendance.date`, `leave_requests.startDate/endDate` ເປັນ `@db.Date` (UTC midnight). ມື້ລານັບມື້ເຮັດວຽກ (ບໍ່ນັບວັນອາທິດ),
  ຫັກເງິນເດືອນ = ພື້ນຖານ / 26 × ມື້ລາບໍ່ຮັບເງິນ.
