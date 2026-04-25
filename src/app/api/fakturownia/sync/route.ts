import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { syncPurchasePrices } from '@/lib/fakturownia/sync';
import { isConfigured } from '@/lib/fakturownia/client';
import { calculateAllMargins } from '@/lib/margin';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    if (!isConfigured()) {
      return NextResponse.json(
        { error: 'Fakturownia not configured. Set FAKTUROWNIA_DOMAIN and FAKTUROWNIA_API_TOKEN.' },
        { status: 400 }
      );
    }

    const start = Date.now();
    const result = await syncPurchasePrices();

    // Auto-recalculate margins with updated purchase prices
    const marginsCount = await calculateAllMargins();

    await prisma.syncLog.create({
      data: {
        type: 'FAKTUROWNIA',
        status: 'SUCCESS',
        itemCount: result.updated,
        message: `${result.total} produktów, ${result.matched} dopasowanych, ${result.updated} zaktualizowanych, ${marginsCount} marż przeliczonych`,
        duration: Date.now() - start,
      },
    });

    return NextResponse.json({ ...result, marginsRecalculated: marginsCount });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Sync failed';
    await prisma.syncLog.create({
      data: { type: 'FAKTUROWNIA', status: 'ERROR', message, duration: 0 },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
