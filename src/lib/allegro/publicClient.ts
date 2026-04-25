/**
 * Allegro market listing client.
 * Uses the existing user OAuth token (seller account) — required for /offers/listing.
 * client_credentials grant does NOT have access to this endpoint (403).
 */

import { getAllegroClient } from './client';

export interface ListingOffer {
  id: string;
  name: string;
  price: number;
  watchersCount: number;
}

export interface MarketListingData {
  offerCount: number;
  priceMin: number;
  priceMedian: number;
  priceMax: number;
  topOffers: ListingOffer[];
  allegroSearchUrl: string;
}

export async function fetchMarketListing(phrase: string): Promise<MarketListingData> {
  const client = getAllegroClient();

  const params = new URLSearchParams({
    phrase,
    limit: '20',
    sort: '-withDeliveryPrice',
    fallback: 'false',
  });

  const data = await client.request<Record<string, unknown>>(`/offers/listing?${params}`);

  const searchMeta = data.searchMeta as Record<string, unknown> | undefined;
  const totalCount: number =
    (searchMeta?.availableCount as number) ??
    (searchMeta?.totalCount as number) ??
    0;

  type RawOffer = {
    id?: string;
    name?: string;
    sellingMode?: { price?: { amount?: string } };
    stats?: { watchersCount?: number };
  };

  const items = data.items as Record<string, RawOffer[]> | undefined;
  const allItems: RawOffer[] = [
    ...((items?.promoted as RawOffer[]) ?? []),
    ...((items?.regular as RawOffer[]) ?? []),
  ];

  const prices = allItems
    .map((item) => parseFloat(item.sellingMode?.price?.amount ?? '0'))
    .filter((p) => p > 0)
    .sort((a, b) => a - b);

  const priceMin = prices[0] ?? 0;
  const priceMax = prices[prices.length - 1] ?? 0;
  const mid = Math.floor(prices.length / 2);
  const priceMedian =
    prices.length > 0
      ? prices.length % 2 === 0
        ? (prices[mid - 1] + prices[mid]) / 2
        : prices[mid]
      : 0;

  const topOffers: ListingOffer[] = allItems.slice(0, 5).map((item) => ({
    id: item.id ?? '',
    name: item.name ?? '',
    price: parseFloat(item.sellingMode?.price?.amount ?? '0'),
    watchersCount: item.stats?.watchersCount ?? 0,
  }));

  const allegroSearchUrl = `https://allegro.pl/listing?string=${encodeURIComponent(phrase)}`;

  return { offerCount: totalCount, priceMin, priceMedian, priceMax, topOffers, allegroSearchUrl };
}
