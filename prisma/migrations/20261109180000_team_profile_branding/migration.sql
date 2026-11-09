-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "brandColor" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "brandLogo" TEXT,
ADD COLUMN     "brandName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "contactEmail" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "contactPhone" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "website" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "whiteLabel" BOOLEAN NOT NULL DEFAULT true;

