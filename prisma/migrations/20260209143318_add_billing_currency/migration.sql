-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_BillingEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "offerId" TEXT,
    "orderId" TEXT,
    "type" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'PLN',
    "description" TEXT,
    "occurredAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BillingEntry_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "BillingEntry_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_BillingEntry" ("amount", "createdAt", "description", "id", "occurredAt", "offerId", "orderId", "type") SELECT "amount", "createdAt", "description", "id", "occurredAt", "offerId", "orderId", "type" FROM "BillingEntry";
DROP TABLE "BillingEntry";
ALTER TABLE "new_BillingEntry" RENAME TO "BillingEntry";
CREATE INDEX "BillingEntry_offerId_idx" ON "BillingEntry"("offerId");
CREATE INDEX "BillingEntry_orderId_idx" ON "BillingEntry"("orderId");
CREATE INDEX "BillingEntry_occurredAt_idx" ON "BillingEntry"("occurredAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
