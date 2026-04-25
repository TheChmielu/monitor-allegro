import { prisma } from '@/lib/db';
import { getAllegroClient } from './client';
import type { AllegroBillingResponse } from './types';
import { subMonths } from 'date-fns';

export async function fetchAndSyncBilling(): Promise<number> {
  const client = getAllegroClient();
  let totalSynced = 0;

  // Fetch last 3 months of billing, month by month to avoid offset limit
  const now = new Date();

  for (let m = 0; m < 3; m++) {
    const monthDate = subMonths(now, m);
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth() + 1;

    // Allegro billing uses occurredAt.gte and occurredAt.lte for date filtering
    const from = `${year}-${String(month).padStart(2, '0')}-01T00:00:00Z`;
    const lastDay = new Date(year, month, 0).getDate();
    const to = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}T23:59:59Z`;

    let offset = 0;
    const limit = 100;

    while (offset < 10000) {
      const params = new URLSearchParams({
        limit: limit.toString(),
        offset: offset.toString(),
        'occurredAt.gte': from,
        'occurredAt.lte': to,
      });

      const data = await client.request<AllegroBillingResponse>(
        `/billing/billing-entries?${params.toString()}`
      );

      if (!data.billingEntries || data.billingEntries.length === 0) break;

      // Batch check which offerIds and orderIds exist (eliminates N+1)
      const offerIds = data.billingEntries.map(e => e.offer?.id).filter(Boolean) as string[];
      const orderIds = data.billingEntries.map(e => e.order?.id).filter(Boolean) as string[];

      const [existingOffers, existingOrders] = await Promise.all([
        offerIds.length > 0
          ? prisma.offer.findMany({ where: { id: { in: offerIds } }, select: { id: true } })
          : [],
        orderIds.length > 0
          ? prisma.order.findMany({ where: { id: { in: orderIds } }, select: { id: true } })
          : [],
      ]);
      const existingOfferIds = new Set(existingOffers.map(o => o.id));
      const existingOrderIds = new Set(existingOrders.map(o => o.id));

      for (const entry of data.billingEntries) {
        const offerId = entry.offer?.id ?? null;
        const orderId = entry.order?.id ?? null;
        const resolvedOfferId = offerId && existingOfferIds.has(offerId) ? offerId : null;
        const resolvedOrderId = orderId && existingOrderIds.has(orderId) ? orderId : null;

        await prisma.billingEntry.upsert({
          where: { id: entry.id },
          update: {
            offerId: resolvedOfferId,
            orderId: resolvedOrderId,
            type: entry.type?.id ?? 'UNKNOWN',
            amount: parseFloat(entry.value?.amount ?? '0'),
            currency: entry.value?.currency ?? 'PLN',
            description: entry.type?.name ?? null,
            occurredAt: new Date(entry.occurredAt),
          },
          create: {
            id: entry.id,
            offerId: resolvedOfferId,
            orderId: resolvedOrderId,
            type: entry.type?.id ?? 'UNKNOWN',
            amount: parseFloat(entry.value?.amount ?? '0'),
            currency: entry.value?.currency ?? 'PLN',
            description: entry.type?.name ?? null,
            occurredAt: new Date(entry.occurredAt),
          },
        });
        totalSynced++;
      }

      if (data.billingEntries.length < limit) break;
      offset += limit;
    }
  }

  return totalSynced;
}

export async function getBillingEntries(params: {
  offerId?: string;
  type?: string;
  page?: number;
  limit?: number;
}) {
  const { offerId, type, page = 1, limit = 50 } = params;

  const where: Record<string, unknown> = {};
  if (offerId) where.offerId = offerId;
  if (type) where.type = type;

  const [entries, total] = await Promise.all([
    prisma.billingEntry.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: { offer: { select: { name: true } } },
    }),
    prisma.billingEntry.count({ where }),
  ]);

  return { entries, total, page, limit, totalPages: Math.ceil(total / limit) };
}
