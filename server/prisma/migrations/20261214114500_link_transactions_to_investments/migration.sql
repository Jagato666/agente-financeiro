-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN IF NOT EXISTS "investmentAssetId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Transaction_investmentAssetId_idx" ON "Transaction"("investmentAssetId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Transaction_investmentAssetId_fkey'
  ) THEN
    ALTER TABLE "Transaction"
      ADD CONSTRAINT "Transaction_investmentAssetId_fkey"
      FOREIGN KEY ("investmentAssetId") REFERENCES "InvestmentAsset"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
