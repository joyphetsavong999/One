-- CreateEnum
CREATE TYPE "SaleChannel" AS ENUM ('RETAIL', 'WHOLESALE');

-- CreateEnum
CREATE TYPE "ShiftStatus" AS ENUM ('OPEN', 'CLOSED');

-- AlterTable
ALTER TABLE "sales" ADD COLUMN     "channel" "SaleChannel" NOT NULL DEFAULT 'RETAIL',
ADD COLUMN     "shiftId" TEXT;

-- CreateTable
CREATE TABLE "cash_shifts" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "ShiftStatus" NOT NULL DEFAULT 'OPEN',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "openingCash" DECIMAL(16,2) NOT NULL,
    "expectedCash" DECIMAL(16,2),
    "closingCash" DECIMAL(16,2),
    "note" TEXT,

    CONSTRAINT "cash_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cash_shifts_code_key" ON "cash_shifts"("code");

-- CreateIndex
CREATE INDEX "cash_shifts_userId_status_idx" ON "cash_shifts"("userId", "status");

-- CreateIndex
CREATE INDEX "cash_shifts_openedAt_idx" ON "cash_shifts"("openedAt");

-- CreateIndex
CREATE INDEX "sales_channel_createdAt_idx" ON "sales"("channel", "createdAt");

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "cash_shifts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_shifts" ADD CONSTRAINT "cash_shifts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── Data migration: ບິນເດີມ — ລູກຄ້າທີ່ໃຊ້ລາຄາສົ່ງ/ໂຄງການ ຖືເປັນຂາຍສົ່ງ ──
UPDATE "sales" s SET "channel" = 'WHOLESALE'
FROM "customers" c
WHERE s."customerId" = c.id AND c."priceTier" <> 'RETAIL';
