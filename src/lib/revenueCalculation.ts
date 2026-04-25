import { prisma } from '@/lib/db';
import { convertToPLN } from './currency';

/**
 * Calculate revenue INCLUDING delivery charges for orders in a period.
 * Revenue is split proportionally among offers when multiple items are in one order.
 *
 * @param periodStart Start of period
 * @param periodEnd End of period
 * @param offerId Optional - calculate for specific offer only
 * @returns Total revenue in PLN including proportional delivery charges
 */
export async function calculateRevenueWithDelivery(
  periodStart: Date,
  periodEnd: Date,
  offerId?: string
): Promise<number> {
  if (offerId) {
    // Per-offer revenue: use order.totalAmount proportionally split by item value.
    // This includes delivery income paid by the buyer, which Allegro also includes
    // when calculating commissions. Carrier costs appear as billing entries (fees),
    // so both sides must be accounted for to get accurate margins.
    // Fallback to unitPrice × quantity when totalAmount = 0 (order synced before payment).
    const items = await prisma.orderItem.findMany({
      where: {
        offerId,
        order: {
          paidAt: { gte: periodStart, lte: periodEnd },
          status: { not: 'CANCELLED' },
        },
      },
      select: {
        unitPrice: true,
        quantity: true,
        currency: true,
        orderId: true,
        order: { select: { totalAmount: true, currency: true } },
      },
    });

    if (items.length === 0) return 0;

    // Fetch all items in these orders to calculate proportional delivery allocation
    const orderIds = [...new Set(items.map(i => i.orderId))];
    const allOrderItems = await prisma.orderItem.findMany({
      where: { orderId: { in: orderIds } },
      select: { orderId: true, unitPrice: true, quantity: true },
    });

    let total = 0;
    for (const item of items) {
      const orderTotal = item.order.totalAmount;
      if (orderTotal > 0) {
        // Proportional split: this offer's share of order.totalAmount (includes delivery)
        const allItemsForOrder = allOrderItems.filter(i => i.orderId === item.orderId);
        const totalItemValue = allItemsForOrder.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
        const itemValue = item.unitPrice * item.quantity;
        const proportion = totalItemValue > 0 ? itemValue / totalItemValue : 1;
        total += convertToPLN(orderTotal * proportion, item.order.currency);
      } else {
        // Fallback: order not yet paid at sync time
        total += convertToPLN(item.unitPrice * item.quantity, item.currency);
      }
    }
    return total;
  }

  // Full revenue (all offers): use order totalAmount which includes delivery.
  // Exclude CANCELLED orders. For orders with totalAmount=0 (synced before payment),
  // fall back to summing their items — matches per-offer calculation logic.
  const orders = await prisma.order.findMany({
    where: {
      paidAt: { gte: periodStart, lte: periodEnd },
      status: { not: 'CANCELLED' },
    },
    select: {
      id: true,
      totalAmount: true,
      currency: true,
    },
  });

  const zeroAmountOrderIds = orders.filter(o => o.totalAmount <= 0).map(o => o.id);
  let fallbackRevenue = 0;
  if (zeroAmountOrderIds.length > 0) {
    const items = await prisma.orderItem.findMany({
      where: { orderId: { in: zeroAmountOrderIds } },
      select: { unitPrice: true, quantity: true, currency: true },
    });
    fallbackRevenue = items.reduce((sum, i) => sum + convertToPLN(i.unitPrice * i.quantity, i.currency), 0);
  }

  const directRevenue = orders
    .filter(o => o.totalAmount > 0)
    .reduce((sum, o) => sum + convertToPLN(o.totalAmount, o.currency), 0);

  return directRevenue + fallbackRevenue;
}

/**
 * Calculate revenue INCLUDING delivery, grouped by offer.
 * Returns Map<offerId, revenue in PLN>
 */
export async function calculateRevenueByOffer(
  periodStart: Date,
  periodEnd: Date
): Promise<Map<string, number>> {
  const revenueMap = new Map<string, number>();

  // Get all orders in period - ONLY orders with positive totalAmount
  const orders = await prisma.order.findMany({
    where: {
      paidAt: { gte: periodStart, lte: periodEnd },
      totalAmount: { gt: 0 }, // Skip cancelled/refunded orders
    },
    select: {
      id: true,
      totalAmount: true,
      currency: true,
    },
  });

  for (const order of orders) {
    const allItemsInOrder = await prisma.orderItem.findMany({
      where: { orderId: order.id },
      select: { offerId: true, unitPrice: true, quantity: true },
    });

    const totalItemValue = allItemsInOrder.reduce((s, i) => s + i.unitPrice * i.quantity, 0);

    // Split order.totalAmount proportionally among offers
    for (const item of allItemsInOrder) {
      const itemValue = item.unitPrice * item.quantity;
      const proportion = totalItemValue > 0 ? itemValue / totalItemValue : 0;
      const offerRevenueFromOrder = order.totalAmount * proportion;
      const revenueInPLN = convertToPLN(offerRevenueFromOrder, order.currency);

      revenueMap.set(item.offerId, (revenueMap.get(item.offerId) ?? 0) + revenueInPLN);
    }
  }

  return revenueMap;
}
