import { NextRequest, NextResponse } from 'next/server';
import { getOffers } from '@/lib/allegro/offers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;

    // Parse sort parameter format: "field-direction" (e.g., "marginPct-desc")
    const sort = searchParams.get('sort') ?? 'marginPct-desc';
    const [sortBy, sortDir] = sort.split('-') as [string, 'asc' | 'desc'];

    const result = await getOffers({
      status: searchParams.get('status') ?? undefined,
      search: searchParams.get('search') ?? undefined,
      page: parseInt(searchParams.get('page') ?? '1'),
      limit: parseInt(searchParams.get('limit') ?? '50'),
      sortBy: sortBy ?? 'marginPct',
      sortDir: sortDir ?? 'desc',
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch offers' },
      { status: 500 }
    );
  }
}
