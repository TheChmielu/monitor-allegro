export interface AdReportRow {
  offerId?: string; // Direct offer ID from Allegro Ads export
  offerName: string;
  clicks: number;
  impressions: number;
  cost: number;
  sales: number;
  roas: number;
  reportDate: Date | null; // null = no date in row, will use filename date or today
}
