import { prisma } from '@/lib/db';
import { getAllegroClient } from './client';
import type { AllegroOffersResponse } from './types';

export async function fetchAndSyncOffers(): Promise<number> {
  const client = getAllegroClient();
  let offset = 0;
  const limit = 100;
  let totalSynced = 0;

  while (true) {
    const params = new URLSearchParams({
      limit: limit.toString(),
      offset: offset.toString(),
    });

    const data = await client.request<AllegroOffersResponse>(
      `/sale/offers?${params.toString()}`
    );

    if (!data.offers || data.offers.length === 0) break;

    for (const offer of data.offers) {
      const price = offer.sellingMode?.price?.amount
        ? parseFloat(offer.sellingMode.price.amount)
        : 0;
      const stock = offer.stock?.available ?? 0;
      // Status is in publication.status, not top-level
      const pub = (offer as unknown as Record<string, unknown>).publication as Record<string, unknown> | undefined;
      const status = (pub?.status as string) ?? offer.status ?? 'INACTIVE';

      // Extract delivery info
      const handlingTime = offer.delivery?.handlingTime ?? null;
      const smartEnabled = handlingTime === 'PT24H' || handlingTime === 'PT48H'; // SMART typically has 24h/48h

      // Get lowest delivery price (usually first shipping rate)
      let deliveryPrice: number | null = null;
      let deliveryMethod: string | null = null;
      if (offer.delivery?.shippingRates && offer.delivery.shippingRates.length > 0) {
        const firstRate = offer.delivery.shippingRates[0];
        deliveryMethod = firstRate.name;
        if (firstRate.price?.amount) {
          deliveryPrice = parseFloat(firstRate.price.amount);
        }
      }

      const offerData = {
        name: offer.name ?? 'Bez nazwy',
        price,
        stock,
        status,
        visits: offer.stats?.visitsCount ?? 0,
        watchers: offer.stats?.watchersCount ?? 0,
        categoryId: offer.category?.id ?? null,
        imageUrl: offer.primaryImage?.url ?? null,
        externalId: offer.external?.id ?? null,
        handlingTime,
        smartEnabled,
        deliveryMethod,
        deliveryPrice,
      };

      await prisma.offer.upsert({
        where: { id: offer.id },
        update: offerData,
        create: {
          id: offer.id,
          ...offerData,
        },
      });
      totalSynced++;
    }

    if (offset + limit >= data.totalCount) break;
    offset += limit;
  }

  return totalSynced;
}

/**
 * Fetch EAN for each offer using /sale/product-offers/{offerId}.
 * EAN is in productSet[].product.parameters with id "225693".
 */
export async function fetchAndSyncEans(): Promise<number> {
  const client = getAllegroClient();

  const offers = await prisma.offer.findMany({
    where: { ean: null },
    select: { id: true },
  });

  let updated = 0;

  for (const offer of offers) {
    try {
      const detail = await client.request<{
        external?: { id?: string };
        productSet?: Array<{
          product?: {
            parameters?: Array<{
              id?: string;
              name?: string;
              values?: string[];
            }>;
          };
        }>;
      }>(`/sale/product-offers/${offer.id}`);

      let ean: string | null = null;

      // EAN is in productSet[0].product.parameters, id="225693"
      if (detail.productSet) {
        for (const ps of detail.productSet) {
          if (!ps.product?.parameters) continue;
          for (const param of ps.product.parameters) {
            if (
              param.id === '225693' ||
              (param.name && param.name.toUpperCase().includes('EAN'))
            ) {
              const val = param.values?.[0];
              if (val && val.length >= 8) {
                ean = val;
                break;
              }
            }
          }
          if (ean) break;
        }
      }

      const externalId = detail.external?.id ?? null;

      if (ean || externalId) {
        await prisma.offer.update({
          where: { id: offer.id },
          data: {
            ...(ean ? { ean } : {}),
            ...(externalId ? { externalId } : {}),
          },
        });
        if (ean) updated++;
      }

      // Rate limit: ~8 req/s
      await new Promise((r) => setTimeout(r, 130));
    } catch (err) {
      console.error(`Failed to fetch EAN for offer ${offer.id}:`, err);
    }
  }

  return updated;
}

interface AllegroCategory {
  id: string;
  name: string;
  parent?: { id: string };
}

/**
 * Fetch full category path for a single categoryId, traversing parent chain.
 * Uses a shared cache to avoid duplicate API calls across offers with same category.
 */
async function fetchCategoryPath(
  client: ReturnType<typeof getAllegroClient>,
  categoryId: string,
  cache: Map<string, string>
): Promise<string> {
  if (cache.has(categoryId)) return cache.get(categoryId)!;

  const pathParts: string[] = [];
  let currentId: string = categoryId;

  for (let i = 0; i < 10; i++) {
    const cacheKey = currentId;
    if (cache.has(cacheKey)) {
      // Prepend cached ancestor path
      const ancestorPath = cache.get(cacheKey)!;
      pathParts.unshift(ancestorPath);
      break;
    }

    try {
      const data = await client.request<AllegroCategory>(`/sale/categories/${currentId}`);
      pathParts.unshift(data.name);

      if (!data.parent?.id) break;
      currentId = data.parent.id;
    } catch {
      break;
    }
  }

  const path = pathParts.join(' > ');
  cache.set(categoryId, path);
  return path;
}

/**
 * Fetch and store category paths for all offers that have a categoryId.
 * Uses a local cache so each unique categoryId is fetched only once.
 */
export async function fetchAndSyncCategoryPaths(): Promise<number> {
  const client = getAllegroClient();

  const offers = await prisma.offer.findMany({
    where: { categoryId: { not: null } },
    select: { id: true, categoryId: true },
  });

  // Deduplicate categoryIds
  const categoryIdToOfferIds = new Map<string, string[]>();
  for (const offer of offers) {
    if (!offer.categoryId) continue;
    const list = categoryIdToOfferIds.get(offer.categoryId) ?? [];
    list.push(offer.id);
    categoryIdToOfferIds.set(offer.categoryId, list);
  }

  const cache = new Map<string, string>();
  let updated = 0;

  for (const [categoryId, offerIds] of categoryIdToOfferIds) {
    try {
      const path = await fetchCategoryPath(client, categoryId, cache);
      if (!path) continue;

      await prisma.offer.updateMany({
        where: { id: { in: offerIds } },
        data: { categoryPath: path },
      });
      updated += offerIds.length;

      // Slight rate limit
      await new Promise((r) => setTimeout(r, 100));
    } catch (err) {
      console.error(`Failed to fetch category path for ${categoryId}:`, err);
    }
  }

  return updated;
}

export async function getOffers(params: {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}) {
  const { status, search, page = 1, limit = 50, sortBy = 'marginPct', sortDir = 'desc' } = params;

  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (search) where.name = { contains: search };

  // Get current month for margin data
  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

  // Fetch all offers matching criteria
  const [allOffers, total] = await Promise.all([
    prisma.offer.findMany({
      where,
      include: {
        marginSnapshots: {
          where: {
            periodStart,
            periodEnd,
          },
          select: {
            margin: true,
            marginPct: true,
            revenue: true,
          },
          take: 1,
        },
      },
    }),
    prisma.offer.count({ where }),
  ]);

  // Flatten margin data
  const offersWithMargin = allOffers.map((o) => ({
    ...o,
    margin: o.marginSnapshots[0]?.margin ?? null,
    marginPct: o.marginSnapshots[0]?.marginPct ?? null,
    revenue: o.marginSnapshots[0]?.revenue ?? null,
    marginSnapshots: undefined,
  }));

  // Sort in memory
  const isMarginSort = ['margin', 'marginPct', 'revenue'].includes(sortBy);
  if (isMarginSort) {
    offersWithMargin.sort((a, b) => {
      const aVal = a[sortBy as keyof typeof a] ?? (sortBy === 'marginPct' ? -9999 : 0);
      const bVal = b[sortBy as keyof typeof b] ?? (sortBy === 'marginPct' ? -9999 : 0);
      const comparison = (aVal as number) - (bVal as number);
      return sortDir === 'asc' ? comparison : -comparison;
    });
  } else {
    offersWithMargin.sort((a, b) => {
      const aVal = a[sortBy as keyof typeof a];
      const bVal = b[sortBy as keyof typeof b];
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return sortDir === 'asc' ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number);
    });
  }

  // Paginate
  const paginatedOffers = offersWithMargin.slice((page - 1) * limit, page * limit);

  return { offers: paginatedOffers, total, page, limit, totalPages: Math.ceil(total / limit) };
}
