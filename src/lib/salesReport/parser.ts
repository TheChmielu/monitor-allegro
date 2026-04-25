import * as XLSX from 'xlsx';
import { fuzzyMatch } from '@/lib/adReports/parser';
import type { AllegroReportRow, EnrichedReportRow } from './types';

export function parseAllegroSalesReport(buffer: ArrayBuffer): AllegroReportRow[] {
  const wb = XLSX.read(buffer, { type: 'array' });

  // Find the sheet and header row dynamically — scan all sheets, all rows up to row 10
  let raw: unknown[][] | null = null;
  let dataStartIndex = -1;
  let offerIdCol = -1;

  outer: for (const sheetName of wb.SheetNames) {
    const candidate = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], { header: 1 });
    for (let ri = 0; ri < Math.min(candidate.length, 10); ri++) {
      const row = candidate[ri] as unknown[];
      if (!row) continue;
      for (let ci = 0; ci < row.length; ci++) {
        if (String(row[ci] ?? '').includes('Identyfikator')) {
          raw = candidate;
          dataStartIndex = ri + 1;
          offerIdCol = ci;
          break outer;
        }
      }
    }
  }

  if (!raw || dataStartIndex < 0) {
    throw new Error(
      'Nie znaleziono arkusza z danymi ofert. Upewnij się, że wgrywasz raport Allegro Analytics.'
    );
  }

  // Column offsets relative to offerIdCol (based on Allegro Analytics report structure)
  const c = (offset: number) => offerIdCol + offset;

  const rows: AllegroReportRow[] = [];
  for (let i = dataStartIndex; i < raw.length; i++) {
    const r = raw[i] as unknown[];
    if (!r || r[offerIdCol] === undefined || r[offerIdCol] === null || r[offerIdCol] === '') continue;

    const subcategories = [r[c(14)], r[c(15)], r[c(16)], r[c(17)], r[c(18)]]
      .map((v) => String(v ?? ''))
      .filter(Boolean);

    rows.push({
      offerId: String(r[c(0)]),
      offerName: String(r[c(-2)] ?? ''),
      transactions: Number(r[c(3)]) || 0,
      unitsSold: Number(r[c(5)]) || 0,
      avgPrice: Number(r[c(7)]) || 0,
      salesValue: Number(r[c(8)]) || 0,
      category: String(r[c(13)] ?? ''),
      subcategories,
      seller: String(r[c(-3)] ?? ''),
      groupCount: Number(r[c(-1)]) || 0,
      productId: String(r[c(1)] ?? ''),
      promoOptions: String(r[c(2)] ?? ''),
      transactionShare: Number(r[c(4)]) || 0,
      unitsSoldShare: Number(r[c(6)]) || 0,
      salesValueShare: Number(r[c(9)]) || 0,
      listedUnits: Number(r[c(10)]) || 0,
      availableUnits: Number(r[c(11)]) || 0,
      availableShare: Number(r[c(12)]) || 0,
    });
  }

  return rows;
}

export function enrichWithMargins(
  rows: AllegroReportRow[],
  offerMap: Map<string, { purchasePrice: number | null; taxRate: number; fakturowniaUrl?: string | null }>,
  offerNamesForFuzzy: { id: string; name: string }[]
): EnrichedReportRow[] {
  return rows.map((row) => {
    let dbOffer = offerMap.get(row.offerId);
    let matchStatus: 'id' | 'fuzzy' | 'unmatched' = dbOffer ? 'id' : 'unmatched';

    if (!dbOffer) {
      let bestMatch: { id: string; score: number } | null = null;
      for (const o of offerNamesForFuzzy) {
        const score = fuzzyMatch(row.offerName, o.name);
        if (score >= 0.5 && (!bestMatch || score > bestMatch.score)) {
          bestMatch = { id: o.id, score };
        }
      }
      if (bestMatch) {
        dbOffer = offerMap.get(bestMatch.id);
        matchStatus = 'fuzzy';
      }
    }

    const purchasePrice = dbOffer?.purchasePrice ?? null;
    const taxRate = dbOffer?.taxRate ?? 23;
    const purchaseCost =
      purchasePrice !== null ? purchasePrice * (1 + taxRate / 100) * row.unitsSold : null;
    const marginPLN = purchaseCost !== null ? row.salesValue - purchaseCost : null;
    const marginPct =
      marginPLN !== null && row.salesValue > 0
        ? (marginPLN / row.salesValue) * 100
        : null;

    const fakturowniaUrl = dbOffer?.fakturowniaUrl ?? null;
    return { ...row, purchasePrice, taxRate, purchaseCost, marginPLN, marginPct, matchStatus, fakturowniaUrl };
  });
}
