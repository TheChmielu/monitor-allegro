import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { parseAllegroSalesReport, enrichWithMargins } from '@/lib/salesReport/parser';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'Nie wgrano pliku' }, { status: 400 });
    }

    const buffer = await file.arrayBuffer();
    const rows = parseAllegroSalesReport(buffer);

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Brak danych w pliku' }, { status: 400 });
    }

    const offers = await prisma.offer.findMany({
      select: { id: true, name: true, purchasePrice: true, taxRate: true, fakturowniaId: true },
    });

    const fakturowniaDomain = process.env.FAKTUROWNIA_DOMAIN;
    const offerMap = new Map(
      offers.map((o) => [
        o.id,
        {
          purchasePrice: o.purchasePrice,
          taxRate: o.taxRate,
          fakturowniaUrl:
            fakturowniaDomain && o.fakturowniaId
              ? `https://${fakturowniaDomain}.fakturownia.pl/products/${o.fakturowniaId}`
              : null,
        },
      ])
    );
    const enriched = enrichWithMargins(rows, offerMap, offers);

    const matched = enriched.filter((r) => r.matchStatus !== 'unmatched').length;
    const withPrice = enriched.filter((r) => r.purchasePrice !== null).length;
    const totalRevenue = enriched.reduce((s, r) => s + r.salesValue, 0);
    const totalMargin = enriched
      .filter((r) => r.marginPLN !== null)
      .reduce((s, r) => s + (r.marginPLN ?? 0), 0);
    const avgMarginPct = totalRevenue > 0 ? (totalMargin / totalRevenue) * 100 : null;

    return NextResponse.json({
      rows: enriched,
      summary: { total: rows.length, matched, withPrice, totalRevenue, totalMargin, avgMarginPct },
    });
  } catch (error) {
    console.error('Sales report analyze error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Błąd analizy pliku' },
      { status: 500 }
    );
  }
}
