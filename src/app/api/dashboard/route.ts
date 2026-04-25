import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { startOfMonth, endOfMonth, format, parseISO, differenceInDays } from 'date-fns';
import { convertToPLN } from '@/lib/currency';
import { calculateRevenueWithDelivery } from '@/lib/revenueCalculation';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const now = new Date();
    const { searchParams } = request.nextUrl;

    const startParam = searchParams.get('start');
    const endParam = searchParams.get('end');

    const periodStart = startParam ? parseISO(startParam) : startOfMonth(now);
    const periodEnd = endParam ? parseISO(endParam + 'T23:59:59.999') : endOfMonth(now);

    // KPIs
    const [activeOffers, totalOrders, commissionFees, shippingFees, adsFees, promoFees] = await Promise.all([
      prisma.offer.count({ where: { status: 'ACTIVE' } }),
      prisma.order.count({ where: { paidAt: { gte: periodStart, lte: periodEnd } } }),
      // Prowizje (SUC)
      prisma.billingEntry.aggregate({
        _sum: { amount: true },
        where: { amount: { lt: 0 }, type: 'SUC', occurredAt: { gte: periodStart, lte: periodEnd } },
      }),
      // Dostawa (HB4, DXP, HLB, DPB, ORB, HXO, HB1, DDP, DTR, DPA, DHR, DPS, HB3, HLA, ITR)
      prisma.billingEntry.aggregate({
        _sum: { amount: true },
        where: {
          amount: { lt: 0 },
          type: { in: ['HB4','DXP','HLB','DPB','ORB','HXO','HB1','DDP','DTR','DPA','DHR','DPS','HB3','HLA','ITR'] },
          occurredAt: { gte: periodStart, lte: periodEnd },
        },
      }),
      // Reklamy Ads (NSP)
      prisma.billingEntry.aggregate({
        _sum: { amount: true },
        where: { amount: { lt: 0 }, type: 'NSP', occurredAt: { gte: periodStart, lte: periodEnd } },
      }),
      // Promowanie / wyróżnienia (FSF, RET, SB1)
      prisma.billingEntry.aggregate({
        _sum: { amount: true },
        where: {
          amount: { lt: 0 },
          type: { in: ['FSF','RET','SB1'] },
          occurredAt: { gte: periodStart, lte: periodEnd },
        },
      }),
    ]);

    const commission = Math.abs(commissionFees._sum.amount ?? 0);
    const shipping = Math.abs(shippingFees._sum.amount ?? 0);
    const ads = Math.abs(adsFees._sum.amount ?? 0);
    const promo = Math.abs(promoFees._sum.amount ?? 0);
    const fees = commission + shipping + ads + promo;

    // Revenue = wartość sprzedaży brutto (jak w Allegro) INCLUDING DELIVERY - with currency conversion
    const revenue = await calculateRevenueWithDelivery(periodStart, periodEnd);

    // Get items with offers for other calculations
    const itemsWithOffers = await prisma.orderItem.findMany({
      where: { order: { paidAt: { gte: periodStart, lte: periodEnd } } },
      select: { unitPrice: true, quantity: true, currency: true, offer: { select: { purchasePrice: true, taxRate: true } } },
    });

    const totalQuantity = itemsWithOffers.reduce((sum, item) => sum + item.quantity, 0);
    // Purchase cost brutto (with VAT) - consistent with Allegro margin calculation
    const purchaseCost = itemsWithOffers.reduce(
      (sum, item) => {
        const vatMul = 1 + (item.offer.taxRate ?? 23) / 100;
        return sum + (item.offer.purchasePrice ?? 0) * vatMul * item.quantity;
      }, 0
    );

    // BRUTTO margin (operational view)
    const profit = revenue - purchaseCost - fees;
    const avgMargin = revenue > 0 ? (profit / revenue) * 100 : 0;

    // NETTO margin (accounting view) - revenue without VAT
    // For simplicity, apply average VAT rate to total revenue (including delivery)
    // Note: This is an approximation as delivery may have different VAT treatment
    const avgVatRate = itemsWithOffers.length > 0
      ? itemsWithOffers.reduce((sum, item) => sum + (item.offer.taxRate ?? 23), 0) / itemsWithOffers.length
      : 23;
    const vatMul = 1 + avgVatRate / 100;
    const revenueNetto = revenue / vatMul;
    const purchaseCostNetto = itemsWithOffers.reduce(
      (sum, item) => sum + (item.offer.purchasePrice ?? 0) * item.quantity, 0
    );
    const profitNetto = revenueNetto - purchaseCostNetto - fees;
    const avgMarginNetto = revenueNetto > 0 ? (profitNetto / revenueNetto) * 100 : 0;

    // Calculate previous period for comparison
    const periodDays = differenceInDays(periodEnd, periodStart);
    const prevPeriodEnd = new Date(periodStart.getTime() - 1); // 1ms before current period start
    const prevPeriodStart = new Date(prevPeriodEnd.getTime() - periodDays * 24 * 60 * 60 * 1000);

    // Previous period revenue INCLUDING DELIVERY
    const prevRevenue = await calculateRevenueWithDelivery(prevPeriodStart, prevPeriodEnd);

    const prevItemsWithOffers = await prisma.orderItem.findMany({
      where: { order: { paidAt: { gte: prevPeriodStart, lte: prevPeriodEnd } } },
      select: { unitPrice: true, quantity: true, currency: true, offer: { select: { purchasePrice: true, taxRate: true } } },
    });
    const prevPurchaseCost = prevItemsWithOffers.reduce(
      (sum, item) => {
        const vatMul = 1 + (item.offer.taxRate ?? 23) / 100;
        return sum + (item.offer.purchasePrice ?? 0) * vatMul * item.quantity;
      }, 0
    );

    // Previous period fees
    const [prevCommission, prevShipping, prevAds, prevPromo] = await Promise.all([
      prisma.billingEntry.aggregate({
        _sum: { amount: true },
        where: { amount: { lt: 0 }, type: 'SUC', occurredAt: { gte: prevPeriodStart, lte: prevPeriodEnd } },
      }),
      prisma.billingEntry.aggregate({
        _sum: { amount: true },
        where: {
          amount: { lt: 0 },
          type: { in: ['HB4','DXP','HLB','DPB','ORB','HXO','HB1','DDP','DTR','DPA','DHR','DPS','HB3','HLA','ITR'] },
          occurredAt: { gte: prevPeriodStart, lte: prevPeriodEnd },
        },
      }),
      prisma.billingEntry.aggregate({
        _sum: { amount: true },
        where: { amount: { lt: 0 }, type: 'NSP', occurredAt: { gte: prevPeriodStart, lte: prevPeriodEnd } },
      }),
      prisma.billingEntry.aggregate({
        _sum: { amount: true },
        where: {
          amount: { lt: 0 },
          type: { in: ['FSF','RET','SB1'] },
          occurredAt: { gte: prevPeriodStart, lte: prevPeriodEnd },
        },
      }),
    ]);

    const prevFees = Math.abs(prevCommission._sum.amount ?? 0) +
                     Math.abs(prevShipping._sum.amount ?? 0) +
                     Math.abs(prevAds._sum.amount ?? 0) +
                     Math.abs(prevPromo._sum.amount ?? 0);
    const prevProfit = prevRevenue - prevPurchaseCost - prevFees;
    const prevAvgMargin = prevRevenue > 0 ? (prevProfit / prevRevenue) * 100 : 0;

    // Previous period NETTO margin
    const prevAvgVatRate = prevItemsWithOffers.length > 0
      ? prevItemsWithOffers.reduce((sum, item) => sum + (item.offer.taxRate ?? 23), 0) / prevItemsWithOffers.length
      : 23;
    const prevVatMul = 1 + prevAvgVatRate / 100;
    const prevRevenueNetto = prevRevenue / prevVatMul;
    const prevPurchaseCostNetto = prevItemsWithOffers.reduce(
      (sum, item) => sum + (item.offer.purchasePrice ?? 0) * item.quantity, 0
    );
    const prevProfitNetto = prevRevenueNetto - prevPurchaseCostNetto - prevFees;
    const prevAvgMarginNetto = prevRevenueNetto > 0 ? (prevProfitNetto / prevRevenueNetto) * 100 : 0;

    // Calculate changes
    const revenueChange = prevRevenue > 0 ? ((revenue - prevRevenue) / prevRevenue) * 100 : 0;
    const profitChange = prevProfit > 0 ? ((profit - prevProfit) / prevProfit) * 100 : 0;
    const marginChange = avgMargin - prevAvgMargin;

    // Top 10 offers by revenue - use matching marginSnapshot period
    const monthStart = startOfMonth(periodStart);
    const monthEnd = endOfMonth(periodEnd);
    const topOffers = await prisma.marginSnapshot.findMany({
      where: { periodStart: monthStart, periodEnd: monthEnd },
      orderBy: { revenue: 'desc' },
      take: 10,
      include: { offer: { select: { name: true, price: true, status: true } } },
    });

    // Problems are synced during manual sync, not on every dashboard load
    const problems = await prisma.problem.findMany({
      where: {
        status: { in: ['OPEN', 'DISMISSED'] },
        offer: { status: 'ACTIVE' }, // Only show problems for active offers
      },
      include: {
        offer: { select: { id: true, name: true, imageUrl: true } },
      },
      orderBy: [
        { status: 'asc' }, // OPEN first
        { severity: 'desc' }, // HIGH first
        { detectedAt: 'desc' },
      ],
    });

    // Group problems by type
    const problemsByType = problems.reduce((acc, p) => {
      if (!acc[p.type]) {
        acc[p.type] = {
          type: p.type,
          count: 0,
          items: [],
        };
      }
      acc[p.type].count++;
      acc[p.type].items.push({
        id: p.id,
        offerId: p.offerId,
        offerName: p.offer.name,
        title: p.title,
        description: p.description,
        severity: p.severity,
        status: p.status,
        value: p.value,
        detectedAt: p.detectedAt,
        lastCheckedAt: p.lastCheckedAt,
      });
      return acc;
    }, {} as Record<string, { type: string; count: number; items: Array<unknown> }>);

    const problemsGrouped = Object.values(problemsByType);

    // Revenue by day for chart - INCLUDING DELIVERY (skip cancelled/refunded orders)
    const recentOrders = await prisma.order.findMany({
      where: {
        paidAt: { gte: periodStart, lte: periodEnd },
        totalAmount: { gt: 0 }, // Skip cancelled/refunded orders
      },
      select: {
        paidAt: true,
        totalAmount: true,
        currency: true,
      },
    });

    const revenueMap = new Map<string, number>();
    for (const order of recentOrders) {
      if (!order.paidAt) continue;
      const day = format(order.paidAt, 'yyyy-MM-dd');
      const amountPLN = convertToPLN(order.totalAmount, order.currency);
      revenueMap.set(day, (revenueMap.get(day) ?? 0) + amountPLN);
    }

    const revenueByDay = Array.from(revenueMap.entries())
      .map(([date, rev]) => ({ date, revenue: rev }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return NextResponse.json({
      kpi: {
        activeOffers,
        totalOrders,
        totalQuantity,
        revenue,
        fees,
        avgMargin,
        commission,
        shipping,
        ads,
        promo,
        purchaseCost,
        profit,
        // NETTO values (accounting view)
        revenueNetto,
        purchaseCostNetto,
        profitNetto,
        avgMarginNetto,
        // Comparison with previous period
        revenueChange,
        profitChange,
        marginChange,
        prevRevenue,
        prevProfit,
        prevAvgMargin,
        prevAvgMarginNetto,
        marginNettoChange: avgMarginNetto - prevAvgMarginNetto,
      },
      topOffers,
      problems: problemsGrouped,
      revenueByDay,
    });
  } catch (error) {
    console.warn('⚠️ Dashboard prerender warning (DYNAMIC_SERVER_USAGE):', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load dashboard' },
      { status: 500 }
    );
  }
}
