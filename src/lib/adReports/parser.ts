import * as XLSX from 'xlsx';
import type { AdReportRow } from './types';

export function parseAdReportXlsx(buffer: ArrayBuffer): AdReportRow[] {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  const rawData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  // DEBUG: Log first row columns
  if (rawData.length > 0) {
    console.log('[Ad Report Parser] Found columns:', Object.keys(rawData[0]));
  }

  const rows: AdReportRow[] = [];

  for (const row of rawData) {
    // Try to find relevant columns (support multiple export formats)
    const offerName = findValue(row, [
      'tytuł klikniętej oferty',
      'tytuł',
      'nazwa',
      'name',
      'oferta',
      'offer',
      'kampania',
      'campaign',
      'produkt',
      'product'
    ]);
    if (!offerName) continue;

    // Try to get offer ID directly (Allegro Ads export has this!)
    const offerId = findValue(row, [
      'numer klikniętej oferty',
      'numer oferty',
      'offer id',
      'id oferty',
      'allegro id'
    ]);

    const clicks = parseNum(findValue(row, ['kliknięcia', 'clicks', 'klik']), 'clicks', 10000000);
    const impressions = parseNum(findValue(row, ['odsłony', 'wyświetlenia', 'impressions', 'imp']), 'impressions', 100000000);
    const cost = parseNum(findValue(row, ['koszt', 'cost', 'wydatki', 'spend']), 'cost', 1000000);
    const sales = parseNum(findValue(row, [
      'wartość sprzedaży',
      'sprzedaż',
      'sales',
      'przychód',
      'revenue',
      'wartość konwersji',
      'conv. value'
    ]), 'sales', 10000000);
    const roas = sales > 0 && cost > 0 ? sales / cost : 0;

    // Try to find date; null means "no date in row" → upload route will use filename date
    const dateStr = findValue(row, ['data', 'date', 'dzień', 'day']);
    let reportDate: Date | null = null;
    if (dateStr) {
      const parsed = new Date(String(dateStr));
      if (!isNaN(parsed.getTime())) reportDate = parsed;
    }

    rows.push({
      offerId: offerId ? String(offerId) : undefined,
      offerName: String(offerName),
      clicks,
      impressions,
      cost,
      sales,
      roas,
      reportDate,
    });
  }

  return rows;
}

function findValue(row: Record<string, unknown>, possibleKeys: string[]): unknown {
  // First pass: try exact matches only
  for (const key of Object.keys(row)) {
    const lowerKey = key.toLowerCase().trim();
    for (const possible of possibleKeys) {
      if (lowerKey === possible) {
        return row[key];
      }
    }
  }

  // Second pass: try includes matches (only if no exact match found)
  for (const key of Object.keys(row)) {
    const lowerKey = key.toLowerCase().trim();
    for (const possible of possibleKeys) {
      if (lowerKey.includes(possible)) {
        return row[key];
      }
    }
  }

  return null;
}

function parseNum(value: unknown, fieldName?: string, maxValue?: number): number {
  if (value === null || value === undefined) return 0;
  const num = typeof value === 'number' ? value : parseFloat(String(value).replace(',', '.').replace(/[^\d.-]/g, ''));

  if (isNaN(num)) return 0;

  // Cap at reasonable max to prevent INTEGER overflow
  const limit = maxValue ?? 2147483647; // Default: 2^31-1 (safe for most DBs)
  if (num > limit) {
    console.warn(`[Ad Report Parser] Value ${num} for field "${fieldName || 'unknown'}" exceeds limit ${limit}, capping to ${limit}`);
    return limit;
  }

  return num;
}

/**
 * Simple fuzzy match: returns score 0-1 for how similar two strings are.
 */
export function fuzzyMatch(a: string, b: string): number {
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9ąćęłńóśźż]/g, ' ').trim();
  const na = normalize(a);
  const nb = normalize(b);

  if (na === nb) return 1;

  const wordsA = na.split(/\s+/);
  const wordsB = nb.split(/\s+/);

  let matchCount = 0;
  for (const w of wordsA) {
    if (w.length < 3) continue;
    if (wordsB.some((wb) => wb.includes(w) || w.includes(wb))) {
      matchCount++;
    }
  }

  const total = wordsA.filter((w) => w.length >= 3).length;
  return total > 0 ? matchCount / total : 0;
}
