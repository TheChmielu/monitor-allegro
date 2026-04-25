import { prisma } from '@/lib/db';
import { fetchAllProducts } from './client';

/**
 * Match Fakturownia products to Allegro offers by:
 * 1. EAN code (exact match)
 * 2. SKU/code (exact match)
 * No fuzzy name matching - too error-prone for similar products.
 */
export async function syncPurchasePrices(): Promise<{
  total: number;
  matched: number;
  updated: number;
  unmatched: number;
}> {
  // First, clear all previous Fakturownia data to avoid stale/wrong matches
  await prisma.offer.updateMany({
    where: { fakturowniaId: { not: null } },
    data: { purchasePrice: null, fakturowniaId: null, taxRate: 23 },
  });

  const products = await fetchAllProducts();
  const offers = await prisma.offer.findMany({
    select: { id: true, name: true, externalId: true, ean: true },
  });

  // Build lookup maps - support multiple offers per EAN/SKU
  const offersByEan = new Map<string, string[]>();
  const offersBySku = new Map<string, string[]>();

  for (const offer of offers) {
    if (offer.ean) {
      const existing = offersByEan.get(offer.ean) ?? [];
      existing.push(offer.id);
      offersByEan.set(offer.ean, existing);
    }
    if (offer.externalId) {
      const existing = offersBySku.get(offer.externalId) ?? [];
      existing.push(offer.id);
      offersBySku.set(offer.externalId, existing);
    }
  }

  let matched = 0;
  let updated = 0;
  let unmatched = 0;

  for (const product of products) {
    const purchasePrice = product.purchase_price_net
      ? parseFloat(product.purchase_price_net)
      : null;

    if (!purchasePrice || purchasePrice <= 0) continue;

    let offerIds: string[] = [];

    // 1. Match by EAN (most reliable)
    if (product.ean_code) {
      offerIds = offersByEan.get(product.ean_code) ?? [];
    }

    // 2. Match by SKU/code if no EAN match
    if (offerIds.length === 0 && product.code) {
      offerIds = offersBySku.get(product.code) ?? [];
    }

    if (offerIds.length > 0) {
      const taxRate = product.tax ? parseFloat(product.tax) : 23;

      // Update ALL offers with this EAN/SKU
      for (const offerId of offerIds) {
        await prisma.offer.update({
          where: { id: offerId },
          data: {
            purchasePrice,
            taxRate,
            fakturowniaId: String(product.id),
          },
        });
        updated++;
      }
      matched++;
    } else {
      unmatched++;
    }
  }

  return { total: products.length, matched, updated, unmatched };
}
