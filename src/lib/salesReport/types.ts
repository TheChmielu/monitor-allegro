export interface AllegroReportRow {
  // Key fields for analysis
  offerId: string;
  offerName: string;
  transactions: number;
  unitsSold: number;
  avgPrice: number;
  salesValue: number;
  category: string;
  subcategories: string[];

  // Pass-through fields for export
  seller: string;
  groupCount: number;
  productId: string;
  promoOptions: string;
  transactionShare: number;
  unitsSoldShare: number;
  salesValueShare: number;
  listedUnits: number;
  availableUnits: number;
  availableShare: number;
}

export interface EnrichedReportRow extends AllegroReportRow {
  purchasePrice: number | null;
  taxRate: number;
  purchaseCost: number | null;
  marginPLN: number | null;
  marginPct: number | null;
  matchStatus: 'id' | 'fuzzy' | 'unmatched';
  fakturowniaUrl: string | null;
}

export interface AnalyzeResponse {
  rows: EnrichedReportRow[];
  summary: {
    total: number;
    matched: number;
    withPrice: number;
    totalRevenue: number;
    totalMargin: number;
    avgMarginPct: number | null;
  };
}
