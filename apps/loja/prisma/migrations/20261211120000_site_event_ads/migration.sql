-- AlterTable: origem de anúncio (Facebook/Instagram) nas visitas
ALTER TABLE "SiteEvent" ADD COLUMN "fbclid" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SiteEvent" ADD COLUMN "campaign" TEXT;
ALTER TABLE "SiteEvent" ADD COLUMN "medium" TEXT;
