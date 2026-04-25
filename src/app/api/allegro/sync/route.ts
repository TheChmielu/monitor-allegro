import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { fetchAndSyncOffers, fetchAndSyncEans, fetchAndSyncCategoryPaths } from '@/lib/allegro/offers';
import { fetchAndSyncBilling } from '@/lib/allegro/billing';
import { fetchAndSyncOrders } from '@/lib/allegro/orders';
import { calculateAllMargins } from '@/lib/margin';
import { syncProblems } from '@/lib/problemAnalysis';
import { startOfMonth, endOfMonth } from 'date-fns';

export const dynamic = 'force-dynamic';

type SyncType = 'OFFERS' | 'ORDERS' | 'BILLING' | 'MARGIN' | 'ALL';
let runningSync: { type: SyncType; startedAt: number } | null = null;

async function syncStep(name: string, fn: () => Promise<number>, start: number) {
  try {
    const count = await fn();
    await prisma.syncLog.create({
      data: { type: name, status: 'SUCCESS', itemCount: count, duration: Date.now() - start },
    });
    return count;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`Sync ${name} error:`, message);
    await prisma.syncLog.create({
      data: { type: name, status: 'ERROR', message, duration: Date.now() - start },
    });
    return 0;
  }
}

async function runSync(type: SyncType, options?: { deep?: boolean }) {
  const start = Date.now();
  let itemCount = 0;
  const deep = options?.deep === true;
  const runLight = type === 'ALL' || type === 'OFFERS' || type === 'ORDERS' || type === 'BILLING';
  const runHeavy = type === 'MARGIN' || (type === 'ALL' && deep);

  if (runLight && (type === 'OFFERS' || type === 'ALL')) {
    itemCount += await syncStep('OFFERS', fetchAndSyncOffers, start);
  }

  // EAN sync is expensive (many per-offer API calls).
  // Run it only for explicit OFFERS sync or deep ALL sync.
  if (type === 'OFFERS' || (type === 'ALL' && deep)) {
    await syncStep('EANS', fetchAndSyncEans, start);
  }

  // Category path sync — fetch full breadcrumbs and store in DB.
  // Runs alongside offers sync (always), deduplicates API calls by categoryId.
  if (type === 'OFFERS' || type === 'ALL') {
    await syncStep('CATEGORY_PATHS', fetchAndSyncCategoryPaths, start);
  }

  if (runLight && (type === 'ORDERS' || type === 'ALL')) {
    itemCount += await syncStep('ORDERS', fetchAndSyncOrders, start);
  }

  if (runLight && (type === 'BILLING' || type === 'ALL')) {
    itemCount += await syncStep('BILLING', fetchAndSyncBilling, start);
  }

  if (runHeavy) {
    itemCount += await syncStep('MARGIN', calculateAllMargins, start);
    // Sync problems after margin calculation (not on every dashboard load)
    await syncStep('PROBLEMS', async () => {
      const now = new Date();
      const result = await syncProblems(startOfMonth(now), endOfMonth(now));
      return result.detected + result.resolved;
    }, start);
  }

  return { success: true, itemCount, duration: Date.now() - start };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const requestedType = typeof body.type === 'string' ? body.type : 'ALL';
    const type: SyncType = ['OFFERS', 'ORDERS', 'BILLING', 'MARGIN', 'ALL'].includes(requestedType)
      ? (requestedType as SyncType)
      : 'ALL';
    const deep = body.deep === true;

    if (runningSync) {
      return NextResponse.json(
        {
          error: `Synchronizacja już trwa (${runningSync.type})`,
          startedAt: runningSync.startedAt,
        },
        { status: 409 }
      );
    }

    runningSync = { type, startedAt: Date.now() };

    // Run sync in background - don't await, return immediately
    runSync(type, { deep }).catch((error) => {
      console.error('Background sync error:', error);
    }).finally(() => {
      runningSync = null;
    });

    return NextResponse.json({
      success: true,
      message: deep ? 'Pełna synchronizacja uruchomiona' : 'Szybka synchronizacja uruchomiona',
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Sync failed' },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const logs = await prisma.syncLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return NextResponse.json({
      logs,
      running: runningSync,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch sync logs' },
      { status: 500 }
    );
  }
}
