import fs from 'fs';
import path from 'path';
import { prisma } from '@/lib/db';
import { parseAdReportXlsx, fuzzyMatch } from './parser';
import type { AdReportRow } from './types';

const AD_REPORTS_FOLDER = process.env.AD_REPORTS_FOLDER_PATH || '';
const MS_PER_DAY = 86_400_000;

function extractDatesFromFilename(filename: string): { startDate: Date | null; endDate: Date | null } {
  // ISO: YYYY-MM-DD
  const isoPattern = /(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})/;
  const isoMatch = filename.match(isoPattern);
  if (isoMatch) {
    return { startDate: new Date(isoMatch[1]), endDate: new Date(isoMatch[2]) };
  }
  // Polish: DD.MM.YYYY
  const plPattern = /(\d{2})\.(\d{2})\.(\d{4}).*?(\d{2})\.(\d{2})\.(\d{4})/;
  const plMatch = filename.match(plPattern);
  if (plMatch) {
    return {
      startDate: new Date(`${plMatch[3]}-${plMatch[2]}-${plMatch[1]}`),
      endDate: new Date(`${plMatch[6]}-${plMatch[5]}-${plMatch[4]}`),
    };
  }
  return { startDate: null, endDate: null };
}

function scanFolder(folderPath: string): string[] {
  if (!fs.existsSync(folderPath)) return [];
  return fs.readdirSync(folderPath).filter((f) => f.endsWith('.xlsx') && !f.startsWith('~$'));
}

function findOfferIdForRow(
  row: AdReportRow,
  offers: Array<{ id: string; name: string }>
): string | null {
  if (row.offerId) {
    return offers.find((o) => o.id === row.offerId)?.id ?? null;
  }
  let bestMatch: { id: string; score: number } | null = null;
  for (const offer of offers) {
    const score = fuzzyMatch(row.offerName, offer.name);
    if (score >= 0.5 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { id: offer.id, score };
    }
  }
  return bestMatch?.id ?? null;
}

async function importFile(filePath: string, filename: string) {
  const nodeBuffer = fs.readFileSync(filePath);
  const arrayBuffer = nodeBuffer.buffer.slice(
    nodeBuffer.byteOffset,
    nodeBuffer.byteOffset + nodeBuffer.byteLength
  ) as ArrayBuffer;

  const rows = parseAdReportXlsx(arrayBuffer);
  if (rows.length === 0) {
    console.log(`[Ad Reports Auto-Import] No data in ${filename}, skipping`);
    return;
  }

  const { startDate, endDate } = extractDatesFromFilename(filename);
  const fallbackDate = startDate ?? new Date();

  if (startDate && endDate) {
    await prisma.adReport.deleteMany({
      where: { reportDate: { gte: startDate, lte: new Date(endDate.getTime() + MS_PER_DAY - 1) } },
    });
  }

  const offers = await prisma.offer.findMany({ select: { id: true, name: true } });
  let imported = 0;
  let matched = 0;

  for (const row of rows) {
    const reportDate = row.reportDate ?? fallbackDate;
    const offerId = findOfferIdForRow(row, offers);
    if (offerId) matched++;

    await prisma.adReport.upsert({
      where: { offerName_reportDate: { offerName: row.offerName, reportDate } },
      create: { offerId, offerName: row.offerName, clicks: row.clicks, impressions: row.impressions, cost: row.cost, sales: row.sales, roas: row.roas, reportDate },
      update: { offerId, clicks: row.clicks, impressions: row.impressions, cost: row.cost, sales: row.sales, roas: row.roas },
    });
    imported++;
  }

  await prisma.adReportUpload.create({
    data: { filename, startDate, endDate, itemCount: imported, matchedCount: matched },
  });
  console.log(`[Ad Reports Auto-Import] Imported ${filename}: ${imported} rows, ${matched} matched`);
}

export async function autoImportAdReportsFromDisk() {
  if (!AD_REPORTS_FOLDER) {
    console.log('[Ad Reports Auto-Import] AD_REPORTS_FOLDER_PATH not set, skipping');
    return;
  }

  const monthlyFolder = path.join(AD_REPORTS_FOLDER, 'Miesięczne');
  const weeklyFolder = path.join(AD_REPORTS_FOLDER, 'Tygodniowe');

  const existingUploads = await prisma.adReportUpload.findMany({
    select: { filename: true, startDate: true, endDate: true },
  });
  const importedFilenames = new Set(existingUploads.map((u) => u.filename));

  const allMonthlyRanges = existingUploads.filter((u) => u.startDate && u.endDate) as Array<{ startDate: Date; endDate: Date }>;

  const monthlyFiles = scanFolder(monthlyFolder);
  const weeklyFiles = scanFolder(weeklyFolder);

  // Include monthly files from this run in coverage check (not yet in DB)
  for (const filename of monthlyFiles) {
    if (!importedFilenames.has(filename)) {
      const { startDate, endDate } = extractDatesFromFilename(filename);
      if (startDate && endDate) allMonthlyRanges.push({ startDate, endDate });
    }
  }

  function isCoveredByMonthly(startDate: Date, endDate: Date): boolean {
    return allMonthlyRanges.some((m) => m.startDate <= startDate && m.endDate >= endDate);
  }

  const queue: Array<{ filePath: string; filename: string }> = [];

  for (const filename of monthlyFiles) {
    if (importedFilenames.has(filename)) {
      console.log(`[Ad Reports Auto-Import] Skipping already imported: ${filename}`);
      continue;
    }
    queue.push({ filePath: path.join(monthlyFolder, filename), filename });
  }

  for (const filename of weeklyFiles) {
    if (importedFilenames.has(filename)) {
      console.log(`[Ad Reports Auto-Import] Skipping already imported: ${filename}`);
      continue;
    }
    const { startDate, endDate } = extractDatesFromFilename(filename);
    if (startDate && endDate && isCoveredByMonthly(startDate, endDate)) {
      console.log(`[Ad Reports Auto-Import] Skipping weekly (covered by monthly): ${filename}`);
      continue;
    }
    queue.push({ filePath: path.join(weeklyFolder, filename), filename });
  }

  if (queue.length === 0) {
    console.log('[Ad Reports Auto-Import] No new files to import');
    return;
  }

  for (const item of queue) {
    try {
      await importFile(item.filePath, item.filename);
    } catch (err) {
      console.error(`[Ad Reports Auto-Import] Error importing ${item.filename}:`, err);
    }
  }
}
