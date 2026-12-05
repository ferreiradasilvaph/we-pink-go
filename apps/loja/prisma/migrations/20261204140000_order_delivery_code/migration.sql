-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "deliveryCode" TEXT,
ADD COLUMN     "dispatchedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "Order_deliveryCode_key" ON "Order"("deliveryCode");
