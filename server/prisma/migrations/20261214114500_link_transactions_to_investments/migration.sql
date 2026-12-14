-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN "investmentAssetId" TEXT;

-- CreateIndex
CREATE INDEX "Transaction_investmentAssetId_idx" ON "Transaction"("investmentAssetId");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_investmentAssetId_fkey" FOREIGN KEY ("investmentAssetId") REFERENCES "InvestmentAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
