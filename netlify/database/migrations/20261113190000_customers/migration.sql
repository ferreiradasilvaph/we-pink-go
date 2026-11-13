-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "customerId" TEXT;

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "phone" TEXT,
    "cpf" TEXT,
    "source" TEXT NOT NULL DEFAULT 'checkout',
    "newsletter" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Customer_email_key" ON "Customer"("email");

-- CreateIndex
CREATE INDEX "Customer_status_idx" ON "Customer"("status");

-- CreateIndex
CREATE INDEX "Customer_source_idx" ON "Customer"("source");

-- CreateIndex
CREATE INDEX "Customer_createdAt_idx" ON "Customer"("createdAt");

-- CreateIndex
CREATE INDEX "Order_customerId_idx" ON "Order"("customerId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill: um cliente por e-mail a partir dos pedidos já existentes (dados do pedido mais recente,
-- data de criação do primeiro pedido) e vínculo Order.customerId.
INSERT INTO "Customer" ("id", "email", "name", "phone", "cpf", "source", "status", "createdAt", "updatedAt")
SELECT DISTINCT ON (lower("customerEmail"))
       'c' || md5(lower("customerEmail")),
       lower("customerEmail"),
       "customerName",
       "customerPhone",
       "customerCpf",
       'checkout',
       'NEW',
       min("createdAt") OVER (PARTITION BY lower("customerEmail")),
       CURRENT_TIMESTAMP
FROM "Order"
ORDER BY lower("customerEmail"), "createdAt" DESC
ON CONFLICT ("email") DO NOTHING;

UPDATE "Order" o
SET "customerId" = c."id"
FROM "Customer" c
WHERE o."customerId" IS NULL AND lower(o."customerEmail") = c."email";
