import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { startOfMonth, endOfMonth, format } from 'date-fns';
import { pl } from 'date-fns/locale';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const startDate = new Date('2026-01-01T00:00:00.000Z');
    const now = new Date();

    const monthlyData = [];

    // Get data for each month from January 2026 to current month
    let currentMonth = new Date(startDate);

    while (currentMonth <= now) {
      const periodStart = startOfMonth(currentMonth);
      const periodEnd = endOfMonth(currentMonth);

      // Get all margin snapshots for this period
      const snapshots = await prisma.marginSnapshot.findMany({
        where: {
          periodStart,
          periodEnd,
        },
        select: {
          revenue: true,
          margin: true,
          marginPct: true,
          fees: true,
          purchaseCost: true,
        },
      });

      if (snapshots.length > 0) {
        const totalRevenue = snapshots.reduce((sum, s) => sum + s.revenue, 0);
        const totalMargin = snapshots.reduce((sum, s) => sum + s.margin, 0);
        const totalFees = snapshots.reduce((sum, s) => sum + s.fees, 0);
        const totalPurchaseCost = snapshots.reduce((sum, s) => sum + s.purchaseCost, 0);
        const avgMarginPct = snapshots.length > 0
          ? snapshots.reduce((sum, s) => sum + s.marginPct, 0) / snapshots.length
          : 0;

        monthlyData.push({
          month: format(periodStart, 'LLLL yyyy', { locale: pl }),
          monthKey: format(periodStart, 'yyyy-MM'),
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
          revenue: totalRevenue,
          margin: totalMargin,
          marginPct: avgMarginPct,
          fees: totalFees,
          purchaseCost: totalPurchaseCost,
          offersCount: snapshots.length,
        });
      }

      currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
    }

    return NextResponse.json({ months: monthlyData });
  } catch (error) {
    console.error('Trends API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch trends' },
      { status: 500 }
    );
  }
}
