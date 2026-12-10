-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "tendered" DECIMAL(16,2);

-- AlterTable
ALTER TABLE "sales" ADD COLUMN     "changeLak" DECIMAL(16,2) NOT NULL DEFAULT 0;
