-- CreateTable
CREATE TABLE "held_bills" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT,
    "customerName" TEXT,
    "itemCount" INTEGER NOT NULL,
    "total" DECIMAL(16,2) NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "held_bills_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "held_bills_createdAt_idx" ON "held_bills"("createdAt");

-- AddForeignKey
ALTER TABLE "held_bills" ADD CONSTRAINT "held_bills_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
