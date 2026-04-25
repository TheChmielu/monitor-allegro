-- AlterTable
ALTER TABLE "Offer" ADD COLUMN "ean" TEXT;
ALTER TABLE "Offer" ADD COLUMN "fakturowniaId" INTEGER;
ALTER TABLE "Offer" ADD COLUMN "purchasePrice" REAL;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_MarginSnapshot" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "offerId" TEXT NOT NULL,
    "periodStart" DATETIME NOT NULL,
    "periodEnd" DATETIME NOT NULL,
    "revenue" REAL NOT NULL,
    "fees" REAL NOT NULL,
    "purchaseCost" REAL NOT NULL DEFAULT 0,
    "margin" REAL NOT NULL,
    "marginPct" REAL NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MarginSnapshot_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_MarginSnapshot" ("createdAt", "fees", "id", "margin", "marginPct", "offerId", "periodEnd", "periodStart", "revenue") SELECT "createdAt", "fees", "id", "margin", "marginPct", "offerId", "periodEnd", "periodStart", "revenue" FROM "MarginSnapshot";
DROP TABLE "MarginSnapshot";
ALTER TABLE "new_MarginSnapshot" RENAME TO "MarginSnapshot";
CREATE INDEX "MarginSnapshot_offerId_idx" ON "MarginSnapshot"("offerId");
CREATE INDEX "MarginSnapshot_periodStart_periodEnd_idx" ON "MarginSnapshot"("periodStart", "periodEnd");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
