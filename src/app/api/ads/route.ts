import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { parseISO } from 'date-fns';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const startParam = searchParams.get('start');
    const endParam = searchParams.get('end');

    let periodStart: Date | undefined;
    let periodEnd: Date | undefined;

    if (startParam && endParam) {
      periodStart = parseISO(startParam);
      periodEnd = parseISO(endParam + 'T23:59:59.999');
    } else {
      // Default: use date range from last uploaded ad report file
      const lastUpload = await prisma.adReportUpload.findFirst({
        orderBy: { uploadedAt: 'desc' },
      });
      if (lastUpload?.startDate && lastUpload?.endDate) {
        periodStart = lastUpload.startDate;
        periodEnd = new Date(lastUpload.endDate.getTime() + 86400000 - 1); // end of day
      }
    }

    const whereClause = periodStart && periodEnd
      ? { reportDate: { gte: periodStart, lte: periodEnd } }
      : {};

    const reports = await prisma.adReport.findMany({
      where: whereClause,
      orderBy: { reportDate: 'desc' },
      include: {
        offer: {
          select: {
            name: true,
            price: true,
            marginSnapshots: {
              take: 1,
              orderBy: { createdAt: 'desc' },
              select: { margin: true, marginPct: true, revenue: true },
            },
          },
        },
      },
    });

    // Aggregate by offer for analysis
    const byOffer = new Map<string, {
      offerName: string;
      offerId: string | null;
      totalClicks: number;
      totalImpressions: number;
      totalCost: number;
      totalSales: number;
      avgRoas: number;
      margin: number | null;
      marginPct: number | null;
    }>();

    for (const r of reports) {
      const key = r.offerId ?? r.offerName;
      const existing = byOffer.get(key);

      if (existing) {
        existing.totalClicks += r.clicks;
        existing.totalImpressions += r.impressions;
        existing.totalCost += r.cost;
        existing.totalSales += r.sales;
      } else {
        const marginData = r.offer?.marginSnapshots[0] ?? null;
        byOffer.set(key, {
          offerName: r.offer?.name ?? r.offerName,
          offerId: r.offerId,
          totalClicks: r.clicks,
          totalImpressions: r.impressions,
          totalCost: r.cost,
          totalSales: r.sales,
          avgRoas: 0,
          margin: marginData?.margin ?? null,
          marginPct: marginData?.marginPct ?? null,
        });
      }
    }

    // Calculate ROAS
    const analysis = Array.from(byOffer.values()).map((a) => ({
      ...a,
      avgRoas: a.totalCost > 0 ? a.totalSales / a.totalCost : 0,
    }));

    // Categorize
    const burningBudget = analysis.filter(
      (a) => a.totalCost > 50 && (a.marginPct === null || a.marginPct < 10)
    );
    const pushHarder = analysis.filter(
      (a) => a.avgRoas > 3 && a.marginPct !== null && a.marginPct > 20
    );

    return NextResponse.json({
      reports,
      analysis,
      burningBudget,
      pushHarder,
      dateRange: periodStart && periodEnd
        ? { start: periodStart.toISOString(), end: periodEnd.toISOString() }
        : null,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch ad reports' },
      { status: 500 }
    );
  }
}
