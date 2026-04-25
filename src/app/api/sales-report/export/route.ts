import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { prisma } from '@/lib/db';
import { parseAllegroSalesReport, enrichWithMargins } from '@/lib/salesReport/parser';

export const dynamic = 'force-dynamic';

const EXPORT_HEADERS = [
  'Sprzedawca',
  'Nazwa oferty',
  'Liczba ofert w grupie',
  'Identyfikator oferty',
  'ID produktu',
  'Opcje promowania',
  'Liczba transakcji',
  'Udział w transakcjach',
  'Sprzedane sztuki',
  'Udział w sprzedanych sztukach',
  'Śr. cena oferty',
  'Wartość sprzedaży',
  'Udział w wartości',
  'Liczba wystawionych sztuk',
  'Dostępna liczba sztuk',
  'Udział dostępnych sztuk',
  'Kategoria',
  'Podkategoria 1',
  'Podkategoria 2',
  'Podkategoria 3',
  'Podkategoria 4',
  'Podkategoria 5',
  'Koszt zakupu (brutto)',
  'Marża PLN',
  'Marża %',
  'Status dopasowania',
];

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'Nie wgrano pliku' }, { status: 400 });
    }

    const buffer = await file.arrayBuffer();
    const rows = parseAllegroSalesReport(buffer);

    const offers = await prisma.offer.findMany({
      select: { id: true, name: true, purchasePrice: true, taxRate: true },
    });

    const offerMap = new Map(
      offers.map((o) => [o.id, { purchasePrice: o.purchasePrice, taxRate: o.taxRate }])
    );
    const enriched = enrichWithMargins(rows, offerMap, offers);

    const aoa: unknown[][] = [EXPORT_HEADERS];
    for (const r of enriched) {
      const subcats = Array.from({ length: 5 }, (_, i) => r.subcategories[i] ?? '');
      aoa.push([
        r.seller,
        r.offerName,
        r.groupCount,
        r.offerId,
        r.productId,
        r.promoOptions,
        r.transactions,
        r.transactionShare,
        r.unitsSold,
        r.unitsSoldShare,
        r.avgPrice,
        r.salesValue,
        r.salesValueShare,
        r.listedUnits,
        r.availableUnits,
        r.availableShare,
        r.category,
        ...subcats,
        r.purchaseCost !== null ? Number(r.purchaseCost.toFixed(2)) : '',
        r.marginPLN !== null ? Number(r.marginPLN.toFixed(2)) : '',
        r.marginPct !== null ? Number(r.marginPct.toFixed(2)) : '',
        r.matchStatus === 'id' ? 'ID' : r.matchStatus === 'fuzzy' ? 'Fuzzy' : 'Brak',
      ]);
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, 'Analiza Marż');
    const xlsxBuffer = new Uint8Array(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer);

    const dateStr = new Date().toISOString().split('T')[0];
    return new NextResponse(xlsxBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="analiza-marz-${dateStr}.xlsx"`,
      },
    });
  } catch (error) {
    console.error('Sales report export error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Błąd eksportu' },
      { status: 500 }
    );
  }
}
