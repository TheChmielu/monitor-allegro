-- CreateTable
CREATE TABLE "VinseoUpload" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "filename" TEXT NOT NULL,
    "startDate" DATETIME,
    "endDate" DATETIME,
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "matchedCount" INTEGER NOT NULL DEFAULT 0,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "VinseoUpload_uploadedAt_idx" ON "VinseoUpload"("uploadedAt");
