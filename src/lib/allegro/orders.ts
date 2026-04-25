import { prisma } from '@/lib/db';
import { getAllegroClient } from './client';
import type { AllegroOrdersResponse } from './types';

export async function fetchAndSyncOrders(): Promise<number> {
  const client = getAllegroClient();
  let offset = 0;
  const limit = 100;
  let totalSynced = 0;

  while (true) {
    const params = new URLSearchParams({
      limit: limit.toString(),
      offset: offset.toString(),
    });

    const data = await client.request<AllegroOrdersResponse>(
      `/order/checkout-forms?${params.toString()}`
    );

    if (!data.checkoutForms || data.checkoutForms.length === 0) break;

    // Batch check which offerIds and existing orderItems exist (eliminates N+1)
    const pageOrderIds = data.checkoutForms.map(f => f.id);
    const allOfferIds = data.checkoutForms
      .flatMap(f => (f.lineItems ?? []).map(i => i.offer?.id))
      .filter(Boolean) as string[];
    const uniqueOfferIds = [...new Set(allOfferIds)];

    const [existingOffers, existingItems] = await Promise.all([
      uniqueOfferIds.length > 0
        ? prisma.offer.findMany({ where: { id: { in: uniqueOfferIds } }, select: { id: true } })
        : [],
      prisma.orderItem.findMany({
        where: { orderId: { in: pageOrderIds } },
        select: { id: true, orderId: true, offerId: true },
      }),
    ]);
    const existingOfferIds = new Set(existingOffers.map(o => o.id));
    // Map "orderId:offerId" -> item id for fast lookup
    const existingItemMap = new Map(existingItems.map(i => [`${i.orderId}:${i.offerId}`, i.id]));

    for (const form of data.checkoutForms) {
      const totalAmount = form.payment?.paidAmount?.amount
        ? parseFloat(form.payment.paidAmount.amount)
        : 0;
      const currency = form.payment?.paidAmount?.currency ?? 'PLN';

      await prisma.order.upsert({
        where: { id: form.id },
        update: {
          buyerLogin: form.buyer?.login ?? null,
          totalAmount,
          currency,
          status: form.status,
          paidAt: form.updatedAt ? new Date(form.updatedAt) : null,
        },
        create: {
          id: form.id,
          buyerLogin: form.buyer?.login ?? null,
          totalAmount,
          currency,
          status: form.status,
          paidAt: form.updatedAt ? new Date(form.updatedAt) : null,
        },
      });

      for (const item of form.lineItems ?? []) {
        if (!item.offer?.id) continue;
        if (!existingOfferIds.has(item.offer.id)) continue;

        const existingId = existingItemMap.get(`${form.id}:${item.offer.id}`);
        if (existingId) {
          await prisma.orderItem.update({
            where: { id: existingId },
            data: {
              quantity: item.quantity,
              unitPrice: parseFloat(item.price?.amount ?? '0'),
              currency: item.price?.currency ?? 'PLN',
            },
          });
        } else {
          await prisma.orderItem.create({
            data: {
              orderId: form.id,
              offerId: item.offer.id,
              quantity: item.quantity,
              unitPrice: parseFloat(item.price?.amount ?? '0'),
              currency: item.price?.currency ?? 'PLN',
            },
          });
        }
      }

      totalSynced++;
    }

    if (offset + limit >= data.totalCount) break;
    offset += limit;
  }

  return totalSynced;
}
