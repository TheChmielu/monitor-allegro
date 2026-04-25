import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { startOfMonth, endOfMonth, parseISO } from 'date-fns';
import { convertToPLN } from '@/lib/currency';


export const dynamic = 'force-dynamic';

// Allegro VAT rates on fees by transaction currency (marketplace country)
function getFeeVatMultiplier(currency: string): number {
  if (currency === 'HUF') return 1.27; // Hungary
  if (currency === 'CZK') return 1.21; // Czech Republic
  return 1.23; // PLN (Poland) and EUR (Slovakia)
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ offerId: string }> }
) {
  try {
    const { offerId } = await params;
    const offer = await prisma.offer.findUnique({
      where: { id: offerId },
    });

    if (!offer) {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }

    const now = new Date();
    const { searchParams } = request.nextUrl;
    const startParam = searchParams.get('start');
    const endParam = searchParams.get('end');

    const periodStart = startParam ? parseISO(startParam) : startOfMonth(now);
    const periodEnd = endParam ? parseISO(endParam + 'T23:59:59.999') : endOfMonth(now);

    const [margin, quantityAgg, orderItems, directFees] = await Promise.all([
      prisma.marginSnapshot.findFirst({
        where: {
          offerId,
          periodStart,
          periodEnd,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.orderItem.aggregate({
        _sum: { quantity: true },
        where: {
          offerId,
          order: { paidAt: { gte: periodStart, lte: periodEnd } },
        },
      }),
      // Order items with order details for revenue breakdown
      // Include order status so we can compute valid/cancelled counts without extra queries
      prisma.orderItem.findMany({
        where: {
          offerId,
          order: { paidAt: { gte: periodStart, lte: periodEnd } },
        },
        include: {
          order: { select: { id: true, paidAt: true, buyerLogin: true, status: true, totalAmount: true, currency: true } },
        },
        orderBy: { order: { paidAt: 'desc' } },
      }),
      // Direct fees (linked to this offer)
      prisma.billingEntry.findMany({
        where: {
          offerId,
          occurredAt: { gte: periodStart, lte: periodEnd },
        },
        orderBy: { occurredAt: 'desc' },
      }),
    ]);

    const quantitySold = quantityAgg._sum.quantity ?? 0;

    // Compute order stats from orderItems (reliable — no totalAmount heuristics)
    // An order is CANCELLED only if its Allegro status is explicitly CANCELLED
    const orderIdToStatus = new Map(orderItems.map(i => [i.order.id, i.order.status]));
    const totalOrdersCount = orderIdToStatus.size;
    const cancelledOrdersCount = [...orderIdToStatus.values()].filter(s => s === 'CANCELLED').length;

    // Revenue brutto: use order.totalAmount proportionally split by item value.
    // Includes delivery income paid by the buyer (Allegro charges commission on product+delivery,
    // and carrier costs are already in billing entries as fees — both sides must match).
    // Fallback to unitPrice × quantity when totalAmount = 0 (order synced before payment).
    const orderIdsForRevenue = [...new Set(orderItems.map(i => i.order.id))];
    const allItemsInOrders = orderIdsForRevenue.length > 0
      ? await prisma.orderItem.findMany({
          where: { orderId: { in: orderIdsForRevenue } },
          select: { orderId: true, unitPrice: true, quantity: true },
        })
      : [];

    const revenueBrutto = orderItems.reduce((sum, item) => {
      const orderTotal = item.order.totalAmount;
      if (orderTotal > 0) {
        const allItemsForOrder = allItemsInOrders.filter(i => i.orderId === item.order.id);
        const totalItemValue = allItemsForOrder.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
        const itemValue = item.unitPrice * item.quantity;
        const proportion = totalItemValue > 0 ? itemValue / totalItemValue : 1;
        return sum + convertToPLN(orderTotal * proportion, item.order.currency);
      } else {
        return sum + convertToPLN(item.unitPrice * item.quantity, item.currency);
      }
    }, 0);
    const vatMultiplier = 1 + (offer.taxRate ?? 23) / 100;
    const revenueNetto = revenueBrutto / vatMultiplier;

    // Purchase cost netto (already netto from Fakturownia)
    const purchaseCostNetto = (offer.purchasePrice ?? 0) * quantitySold;

    // Direct fees (sum ALL: charges are negative, refunds are positive)
    // Negate sum so charges become positive costs and refunds reduce costs
    // Convert to PLN
    let directFeesBrutto = 0;
    let directFeesNetto = 0;
    for (const f of directFees) {
      const amountInPLN = convertToPLN(f.amount, f.currency);
      directFeesBrutto += amountInPLN;
      directFeesNetto += amountInPLN / getFeeVatMultiplier(f.currency);
    }
    const directFeesTotal = -directFeesBrutto;
    const directFeesTotalNetto = -directFeesNetto;

    // NEW LOGIC: Get ALL order-level fees in period (by occurredAt), regardless of order date
    let orderFeesForOffer = 0;
    let orderFeesForOfferNetto = 0;
    const orderFeesDetails: Array<{ orderId: string; feeType: string; totalFee: number; attributedFee: number; description: string; occurredAt: Date }> = [];

    if (!offer.smartEnabled) {
      // Get all order-level fees in period (charges + refunds)
      const orderLevelFees = await prisma.billingEntry.findMany({
        where: {
          offerId: null,
          orderId: { not: null },
          occurredAt: { gte: periodStart, lte: periodEnd },
        },
      });

      for (const fee of orderLevelFees) {
        if (!fee.orderId) continue;

        // Check if this offer was in the order (even if order outside period)
        const allItemsInOrder = await prisma.orderItem.findMany({
          where: { orderId: fee.orderId },
          select: { offerId: true, unitPrice: true, quantity: true, offer: { select: { smartEnabled: true } } },
        });

        // Skip if this offer is not in this order
        if (!allItemsInOrder.find(item => item.offerId === offerId)) continue;

        // Build value map ONLY for non-SMART offers
        const offerValues = new Map<string, number>();
        for (const item of allItemsInOrder) {
          if (!item.offer.smartEnabled) {
            offerValues.set(item.offerId, (offerValues.get(item.offerId) ?? 0) + item.unitPrice * item.quantity);
          }
        }

        const totalValue = Array.from(offerValues.values()).reduce((s, v) => s + v, 0);
        const offerValue = offerValues.get(offerId) ?? 0;

        if (totalValue > 0 && offerValue > 0) {
          // fee.amount is negative for charges, positive for refunds
          // Convert fee to PLN and then apply proportional split
          const feeInPLN = convertToPLN(fee.amount, fee.currency);
          const proportion = offerValue / totalValue;
          const proportionalAmount = feeInPLN * proportion;
          orderFeesForOffer += proportionalAmount;
          orderFeesForOfferNetto += (feeInPLN / getFeeVatMultiplier(fee.currency)) * proportion;

          // For display: negate so charges show as positive costs, refunds as negative credits
          const attributedFee = -proportionalAmount;
          orderFeesDetails.push({
            orderId: fee.orderId,
            feeType: fee.type,
            totalFee: -feeInPLN,
            attributedFee,
            description: fee.description ?? fee.type,
            occurredAt: fee.occurredAt,
          });
        }
      }
    }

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

    // Detect post-delivery returns: positive order-level billing entries in period
    // linked to orders containing this offer (Allegro creates commission refund entries
    // when a return is processed; the order status stays FILLED/READY_FOR_PROCESSING)
    const positiveOrderEntries = await prisma.billingEntry.findMany({
      where: {
        offerId: null,
        orderId: { not: null },
        amount: { gt: 0 },
        occurredAt: { gte: periodStart, lte: periodEnd },
      },
      select: { orderId: true },
    });
    let returnedOrdersCount = 0;
    if (positiveOrderEntries.length > 0) {
      const uniqueRefundOrderIds = [...new Set(
        positiveOrderEntries.map(e => e.orderId!).filter(Boolean)
      )];
      const returnedItems = await prisma.orderItem.findMany({
        where: { offerId, orderId: { in: uniqueRefundOrderIds } },
        select: { orderId: true },
      });
      returnedOrdersCount = new Set(returnedItems.map(i => i.orderId)).size;
    }

    // orderFeesForOffer is sum of fee amounts (negative charges, positive refunds)
    // Negate it so charges become costs and refunds reduce costs
    const totalFees = directFeesTotal - orderFeesForOffer + adsPromoShare;
    // Netto fees: each fee divided by its country-specific VAT multiplier
    // Ads are assumed PLN/23% VAT (Allegro Ads billed from Poland)
    const totalFeesNetto = directFeesTotalNetto - orderFeesForOfferNetto + adsPromoShare / 1.23;

    // Group fees by type for breakdown
    const feesByType = new Map<string, { count: number; total: number; items: Array<{ id: string; amount: number; description: string; occurredAt: Date; orderId?: string; attributedAmount?: number }> }>();

    // Add direct fees (charges as positive, refunds as negative)
    for (const fee of directFees) {
      const existing = feesByType.get(fee.type) ?? { count: 0, total: 0, items: [] };
      existing.count++;
      // Convert to PLN and negate: charges (negative) become positive, refunds (positive) become negative
      const amt = -convertToPLN(fee.amount, fee.currency);
      existing.total += amt;
      existing.items.push({
        id: fee.id,
        amount: amt,
        description: fee.description ?? fee.type,
        occurredAt: fee.occurredAt,
      });
      feesByType.set(fee.type, existing);
    }

    // Add proportional order fees
    for (const detail of orderFeesDetails) {
      const existing = feesByType.get(detail.feeType) ?? { count: 0, total: 0, items: [] };
      existing.count++;
      existing.total += detail.attributedFee;
      existing.items.push({
        id: detail.orderId,
        amount: detail.attributedFee,
        description: `${detail.description} (proporcja: ${detail.attributedFee.toFixed(2)} z ${detail.totalFee.toFixed(2)} zł)`,
        occurredAt: detail.occurredAt,
        orderId: detail.orderId,
        attributedAmount: detail.attributedFee,
      });
      feesByType.set(detail.feeType, existing);
    }

    // Add ads/promo share
    if (adsPromoShare > 0) {
      const existing = feesByType.get('ADS_PROMO') ?? { count: 0, total: 0, items: [] };
      existing.count = adReports.length > 0 ? adReports.length : 1;
      existing.total = adsPromoShare;

      if (adReports.length > 0) {
        // Show individual ad reports from imported XLSX
        for (const report of adReports) {
          existing.items.push({
            id: `ad-${report.id}`,
            amount: report.cost,
            description: `Allegro Ads (${new Date(report.reportDate).toLocaleDateString('pl-PL')}) - ${report.clicks} kliknięć`,
            occurredAt: report.reportDate,
          });
        }
      } else {
        // Show proportional share
        existing.items.push({
          id: 'ads-promo',
          amount: adsPromoShare,
          description: 'Allegro Ads (udział proporcjonalny)',
          occurredAt: new Date(),
        });
      }
      feesByType.set('ADS_PROMO', existing);
    }

    const breakdown = {
      revenue: {
        brutto: revenueBrutto,
        netto: revenueNetto,
        vatRate: offer.taxRate ?? 23,
        orders: orderItems.map((item) => {
          const subtotalBrutto = item.unitPrice * item.quantity;
          const subtotalNetto = subtotalBrutto / vatMultiplier;
          // Convert to PLN for display
          const subtotalBruttoPLN = convertToPLN(subtotalBrutto, item.currency);
          const subtotalNettoPLN = convertToPLN(subtotalNetto, item.currency);
          return {
            orderId: item.order.id,
            paidAt: item.order.paidAt,
            buyerLogin: item.order.buyerLogin,
            quantity: item.quantity,
            unitPriceBrutto: convertToPLN(item.unitPrice, item.currency),
            unitPriceNetto: convertToPLN(item.unitPrice / vatMultiplier, item.currency),
            subtotalBrutto: subtotalBruttoPLN,
            subtotalNetto: subtotalNettoPLN,
            currency: item.currency,
            originalSubtotalBrutto: item.currency !== 'PLN' ? subtotalBrutto : undefined,
          };
        }),
      },
      purchaseCost: {
        netto: purchaseCostNetto,
        pricePerUnit: offer.purchasePrice ?? 0,
        quantity: quantitySold,
      },
      fees: {
        total: totalFees,
        netto: totalFeesNetto,
        direct: directFeesTotal,
        orderLevel: orderFeesForOffer,
        adsPromo: adsPromoShare,
        byType: Array.from(feesByType.entries()).map(([type, data]) => ({
          type,
          count: data.count,
          total: data.total,
          items: data.items.map((f) => ({
            id: f.id,
            amount: f.amount,
            description: f.description,
            occurredAt: f.occurredAt,
            orderId: f.orderId,
          })),
        })),
      },
    };

    return NextResponse.json({
      offer,
      margin,
      quantitySold,
      breakdown,
      orderStats: {
        total: totalOrdersCount,
        cancelled: cancelledOrdersCount,
        returned: returnedOrdersCount,
        valid: totalOrdersCount - cancelledOrdersCount,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch offer' },
      { status: 500 }
    );
  }
}
