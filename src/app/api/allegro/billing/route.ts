import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  // Keep dynamic signal outside try/catch so Next can properly mark this route as dynamic during build.
  const { searchParams } = request.nextUrl;
  const page = Number.parseInt(searchParams.get('page') ?? '1', 10);
  const limit = Number.parseInt(searchParams.get('limit') ?? '50', 10);

  try {
    // Lazy import prevents module-evaluation issues from failing the build step.
    const { getBillingEntries } = await import('@/lib/allegro/billing');
    const result = await getBillingEntries({
      offerId: searchParams.get('offerId') ?? undefined,
      type: searchParams.get('type') ?? undefined,
      page: Number.isNaN(page) ? 1 : page,
      limit: Number.isNaN(limit) ? 50 : limit,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch billing entries' },
      { status: 500 }
    );
  }
}
