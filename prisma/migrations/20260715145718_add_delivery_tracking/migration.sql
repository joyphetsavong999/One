-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('NONE', 'PENDING', 'DELIVERED');

-- AlterTable
ALTER TABLE "sales" ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "deliveryDate" TIMESTAMP(3),
ADD COLUMN     "deliveryStatus" "DeliveryStatus" NOT NULL DEFAULT 'NONE';
