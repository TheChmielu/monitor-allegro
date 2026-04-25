-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Offer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "price" REAL NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'INACTIVE',
    "visits" INTEGER NOT NULL DEFAULT 0,
    "watchers" INTEGER NOT NULL DEFAULT 0,
    "categoryId" TEXT,
    "imageUrl" TEXT,
    "externalId" TEXT,
    "ean" TEXT,
    "purchasePrice" REAL,
    "taxRate" REAL NOT NULL DEFAULT 23,
    "fakturowniaId" TEXT,
    "deliveryMethod" TEXT,
    "deliveryPrice" REAL,
    "smartEnabled" BOOLEAN NOT NULL DEFAULT false,
    "handlingTime" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Offer" ("categoryId", "createdAt", "ean", "externalId", "fakturowniaId", "id", "imageUrl", "name", "price", "purchasePrice", "status", "stock", "taxRate", "updatedAt", "visits", "watchers") SELECT "categoryId", "createdAt", "ean", "externalId", "fakturowniaId", "id", "imageUrl", "name", "price", "purchasePrice", "status", "stock", "taxRate", "updatedAt", "visits", "watchers" FROM "Offer";
DROP TABLE "Offer";
ALTER TABLE "new_Offer" RENAME TO "Offer";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
