import { prisma } from '@/lib/db';
import { startOfMonth, endOfMonth } from 'date-fns';
import { convertToPLN } from './currency';
import { calculateRevenueWithDelivery } from './revenueCalculation';

export async function calculateMarginForOffer(offerId: string, periodStart: Date, periodEnd: Date) {
  // Get offer with purchase price, tax rate, and delivery info
  const offer = await prisma.offer.findUnique({
    where: { id: offerId },
    select: { purchasePrice: true, taxRate: true, smartEnabled: true },
  });

  // Revenue = wartość sprzedaży (brutto, jak w Allegro) INCLUDING DELIVERY
  // Use helper function to calculate revenue with proportional delivery split
  const revenue = await calculateRevenueWithDelivery(periodStart, periodEnd, offerId);

  // Get quantity for this offer - all orders in period (totalAmount=0 can mean unpaid at sync time, not cancelled)
  // Cancelled orders have status = 'CANCELLED'
  const orderItems = await prisma.orderItem.findMany({
    where: {
      offerId,
      order: {
        paidAt: { gte: periodStart, lte: periodEnd },
      },
    },
    select: { quantity: true },
  });

  const totalQuantity = orderItems.reduce((sum, item) => sum + item.quantity, 0);

  // Purchase cost netto (without VAT) - consistent with NETTO margin calculation
  const vatMultiplier = 1 + (offer?.taxRate ?? 23) / 100;
  const purchaseCost = (offer?.purchasePrice ?? 0) * totalQuantity;

  // Fees directly linked to this offer (commissions etc.)
  const directFees = await prisma.billingEntry.findMany({
    where: {
      offerId,
      occurredAt: { gte: periodStart, lte: periodEnd },
    },
  });

  // NEW LOGIC: Get ALL order-level fees in period (by occurredAt), regardless of order date
  // Includes both charges (negative) and refunds (positive)
  const orderLevelFees = await prisma.billingEntry.findMany({
    where: {
      offerId: null,
      orderId: { not: null },
      occurredAt: { gte: periodStart, lte: periodEnd },
    },
  });

  // Batch fetch all order items for all relevant orders (avoid N+1)
  const orderIds = [...new Set(orderLevelFees.map(f => f.orderId).filter(Boolean) as string[])];
  const allOrderItems = orderIds.length > 0 ? await prisma.orderItem.findMany({
    where: { orderId: { in: orderIds } },
    select: { orderId: true, offerId: true, unitPrice: true, quantity: true, offer: { select: { smartEnabled: true } } },
  }) : [];
  const itemsByOrderId = new Map<string, typeof allOrderItems>();
  for (const item of allOrderItems) {
    if (!itemsByOrderId.has(item.orderId)) itemsByOrderId.set(item.orderId, []);
    itemsByOrderId.get(item.orderId)!.push(item);
  }

  // For order-level fees (shipping), split proportionally but ONLY among non-SMART offers
  let orderFeesForOffer = 0;
  for (const fee of orderLevelFees) {
    if (!fee.orderId) continue;

    const allItemsInOrder = itemsByOrderId.get(fee.orderId) ?? [];

    // Skip if this offer is not in this order
    if (!allItemsInOrder.find(item => item.offerId === offerId)) continue;

    // Build value map ONLY for non-SMART offers
    const offerValues = new Map<string, number>();
    for (const item of allItemsInOrder) {
      if (!item.offer.smartEnabled) {
        offerValues.set(item.offerId, (offerValues.get(item.offerId) ?? 0) + item.unitPrice * item.quantity);
      }
    }

    // If current offer is SMART, skip this fee (it has its own direct fees)
    if (offer?.smartEnabled) continue;

    const totalValue = Array.from(offerValues.values()).reduce((s, v) => s + v, 0);
    const offerValue = offerValues.get(offerId) ?? 0;

    if (totalValue > 0) {
      // Convert fee to PLN and then apply proportional split
      const feeInPLN = convertToPLN(fee.amount, fee.currency);
      orderFeesForOffer += feeInPLN * (offerValue / totalValue);
    }
  }

  // Sum ALL direct fees (charges are negative, refunds are positive)
  // Negate the sum so charges become positive costs and refunds reduce costs
  // Convert to PLN
  const directFeesTotal = -directFees.reduce((sum, e) => {
    const amountInPLN = convertToPLN(e.amount, e.currency);
    return sum + amountInPLN;
  }, 0);

  // Ads/Promo fees: Use ONLY imported AdReport data (no proportional fallback)
  let adsPromoShare = 0;

  // Check if we have AdReport data (from uploaded XLSX report)
  const adReports = await prisma.adReport.findMany({
    where: {
      offerId,
      reportDate: { gte: periodStart, lte: periodEnd },
    },
  });

  if (adReports.length > 0) {
    // Use actual costs from imported report
    adsPromoShare = adReports.reduce((sum, report) => sum + report.cost, 0);
  }
  // No fallback - if no AdReport, ads cost = 0

  // orderFeesForOffer is sum of fee.amount (negative for charges, positive for refunds)
  // Negate it so charges become costs and refunds reduce costs
  const fees = directFeesTotal - orderFeesForOffer + adsPromoShare;

  // NETTO margin: remove VAT from revenue, use netto purchase cost
  const revenueNetto = revenue / vatMultiplier;
  const margin = revenueNetto - purchaseCost - fees;
  const marginPct = revenueNetto > 0 ? (margin / revenueNetto) * 100 : 0;

  return { revenue, fees, purchaseCost, margin, marginPct };
}

export async function calculateAllMargins(): Promise<number> {
  const now = new Date();
  const startDate = new Date('2026-01-01T00:00:00.000Z'); // Start from January 2026

  let count = 0;

  // Calculate for each month from January 2026 to current month
  let currentMonth = new Date(startDate);

  while (currentMonth <= now) {
    const periodStart = startOfMonth(currentMonth);
    const periodEnd = endOfMonth(currentMonth);

    console.log(`Calculating margins for period: ${periodStart.toISOString()} to ${periodEnd.toISOString()}`);

    const offersWithActivity = await prisma.offer.findMany({
      where: {
        OR: [
          { orderItems: { some: { order: { paidAt: { gte: periodStart, lte: periodEnd } } } } },
          { billingEntries: { some: { occurredAt: { gte: periodStart, lte: periodEnd } } } },
        ],
      },
      select: { id: true },
    });

    console.log(`  Found ${offersWithActivity.length} offers with activity`);

    for (const offer of offersWithActivity) {
      const { revenue, fees, purchaseCost, margin, marginPct } = await calculateMarginForOffer(
        offer.id,
        periodStart,
        periodEnd
      );

      const existing = await prisma.marginSnapshot.findFirst({
        where: { offerId: offer.id, periodStart, periodEnd },
        select: { id: true },
      });

      if (existing) {
        await prisma.marginSnapshot.update({
          where: { id: existing.id },
          data: { revenue, fees, purchaseCost, margin, marginPct },
        });
      } else {
        await prisma.marginSnapshot.create({
          data: {
            offerId: offer.id,
            periodStart,
            periodEnd,
            revenue,
          fees,
          purchaseCost,
          margin,
          marginPct,
        },
      });
      }
      count++;
    }

    // Move to next month
    currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
  }

  console.log(`Total margin snapshots created/updated: ${count}`);
  return count;
}
