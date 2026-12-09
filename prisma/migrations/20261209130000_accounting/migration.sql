-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "JournalSource" AS ENUM ('AUTO', 'MANUAL', 'OPENING');

-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "accountId" TEXT,
ADD COLUMN     "method" "PaymentMethod" NOT NULL DEFAULT 'CASH';

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AccountType" NOT NULL,
    "parentId" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fiscal_periods" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "status" "PeriodStatus" NOT NULL DEFAULT 'OPEN',
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,

    CONSTRAINT "fiscal_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entries" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "source" "JournalSource" NOT NULL DEFAULT 'AUTO',
    "refType" TEXT,
    "refId" TEXT,
    "memo" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reversalOfId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_lines" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "debit" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "note" TEXT,

    CONSTRAINT "journal_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_payments" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "purchaseId" TEXT,
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "supplier_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "accounts_code_key" ON "accounts"("code");

-- CreateIndex
CREATE UNIQUE INDEX "fiscal_periods_year_month_key" ON "fiscal_periods"("year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_code_key" ON "journal_entries"("code");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_reversalOfId_key" ON "journal_entries"("reversalOfId");

-- CreateIndex
CREATE INDEX "journal_entries_date_idx" ON "journal_entries"("date");

-- CreateIndex
CREATE INDEX "journal_entries_refType_refId_idx" ON "journal_entries"("refType", "refId");

-- CreateIndex
CREATE INDEX "journal_lines_accountId_idx" ON "journal_lines"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_payments_code_key" ON "supplier_payments"("code");

-- CreateIndex
CREATE INDEX "supplier_payments_supplierId_paidAt_idx" ON "supplier_payments"("supplierId", "paidAt");

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "journal_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "journal_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "purchases"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_payments" ADD CONSTRAINT "supplier_payments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ════════════ ຜັງບັນຊີເລີ່ມຕົ້ນ (ບັນຊີຂອງລະບົບ — ລົງອັດຕະໂນມັດ) ════════════
INSERT INTO "accounts" ("id", "code", "name", "type", "parentId", "isSystem") VALUES
  ('acc_1000', '1000', 'ສິນຊັບ',                     'ASSET',     NULL,       true),
  ('acc_1101', '1101', 'ເງິນສົດ',                    'ASSET',     'acc_1000', true),
  ('acc_1102', '1102', 'ເງິນຝາກທະນາຄານ',              'ASSET',     'acc_1000', true),
  ('acc_1201', '1201', 'ລູກໜີ້ການຄ້າ',                 'ASSET',     'acc_1000', true),
  ('acc_1301', '1301', 'ສິນຄ້າຄົງເຫຼືອ',               'ASSET',     'acc_1000', true),
  ('acc_2000', '2000', 'ໜີ້ສິນ',                      'LIABILITY', NULL,       true),
  ('acc_2101', '2101', 'ເຈົ້າໜີ້ການຄ້າ',               'LIABILITY', 'acc_2000', true),
  ('acc_2201', '2201', 'ເງິນເດືອນຄ້າງຈ່າຍ',            'LIABILITY', 'acc_2000', true),
  ('acc_3000', '3000', 'ທຶນ',                         'EQUITY',    NULL,       true),
  ('acc_3101', '3101', 'ທຶນ / ຍອດຍົກມາ',              'EQUITY',    'acc_3000', true),
  ('acc_3201', '3201', 'ກຳໄລສະສົມ',                  'EQUITY',    'acc_3000', true),
  ('acc_4000', '4000', 'ລາຍຮັບ',                      'REVENUE',   NULL,       true),
  ('acc_4101', '4101', 'ລາຍຮັບຈາກການຂາຍ',            'REVENUE',   'acc_4000', true),
  ('acc_5000', '5000', 'ຄ່າໃຊ້ຈ່າຍ',                   'EXPENSE',   NULL,       true),
  ('acc_5101', '5101', 'ຕົ້ນທຶນຂາຍ',                  'EXPENSE',   'acc_5000', true),
  ('acc_5201', '5201', 'ສະຕັອກຂາດ / ເກີນ (ຈາກການນັບ)', 'EXPENSE',   'acc_5000', true),
  ('acc_5202', '5202', 'ເງິນສົດຂາດ / ເກີນ (ກະ)',       'EXPENSE',   'acc_5000', true),
  ('acc_5301', '5301', 'ຄ່າຂົນສົ່ງ',                   'EXPENSE',   'acc_5000', true),
  ('acc_5302', '5302', 'ຄ່າແຮງງານ',                   'EXPENSE',   'acc_5000', true),
  ('acc_5303', '5303', 'ຄ່າໄຟ / ນ້ຳ',                  'EXPENSE',   'acc_5000', true),
  ('acc_5304', '5304', 'ຄ່າເຊົ່າ',                     'EXPENSE',   'acc_5000', true),
  ('acc_5399', '5399', 'ຄ່າໃຊ້ຈ່າຍອື່ນໆ',               'EXPENSE',   'acc_5000', true),
  ('acc_5401', '5401', 'ເງິນເດືອນ ແລະຄ່າແຮງພະນັກງານ',  'EXPENSE',   'acc_5000', true);

-- ຄ່າໃຊ້ຈ່າຍເດີມ: ປະເພດທີ່ເກັບເປັນຂໍ້ຄວາມ (ຕາມພາສາທີ່ເລືອກຕອນບັນທຶກ) → ບັນຊີ
UPDATE "expenses" SET "accountId" = CASE
  WHEN "category" IN ('ຄ່າຂົນສົ່ງ', 'ค่าขนส่ง', '运输费', 'Transport') THEN 'acc_5301'
  WHEN "category" IN ('ຄ່າແຮງງານ', 'ค่าแรงงาน', '人工费', 'Labor') THEN 'acc_5302'
  WHEN "category" IN ('ຄ່າໄຟ/ນ້ຳ', 'ค่าไฟ/น้ำ', '水电费', 'Utilities') THEN 'acc_5303'
  WHEN "category" IN ('ຄ່າເຊົ່າ', 'ค่าเช่า', '租金', 'Rent') THEN 'acc_5304'
  ELSE 'acc_5399'
END;
