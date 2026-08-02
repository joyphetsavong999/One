-- CreateTable
CREATE TABLE "printed_docs" (
    "id" TEXT NOT NULL,
    "saleId" TEXT,
    "quoteId" TEXT,
    "docType" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "html" BYTEA NOT NULL,
    "size" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "printed_docs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "printed_docs_saleId_idx" ON "printed_docs"("saleId");

-- CreateIndex
CREATE INDEX "printed_docs_quoteId_idx" ON "printed_docs"("quoteId");

-- CreateIndex
CREATE INDEX "printed_docs_createdAt_idx" ON "printed_docs"("createdAt");

-- AddForeignKey
ALTER TABLE "printed_docs" ADD CONSTRAINT "printed_docs_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "printed_docs" ADD CONSTRAINT "printed_docs_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "printed_docs" ADD CONSTRAINT "printed_docs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
