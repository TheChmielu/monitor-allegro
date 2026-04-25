import { NextRequest, NextResponse } from 'next/server';
import { fetchMarketListing } from '@/lib/allegro/publicClient';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const phrase = request.nextUrl.searchParams.get('phrase');
    if (!phrase || phrase.trim().length < 2) {
      return NextResponse.json({ error: 'Podaj frazę (min. 2 znaki)' }, { status: 400 });
    }

    const data = await fetchMarketListing(phrase.trim());
    return NextResponse.json(data);
  } catch (error) {
    console.error('Market research error:', error);
    const msg = error instanceof Error ? error.message : 'Błąd pobierania danych z Allegro';
    const is403 = msg.includes('403');
    return NextResponse.json(
      { error: msg },
      { status: is403 ? 403 : 500 }
    );
  }
}
