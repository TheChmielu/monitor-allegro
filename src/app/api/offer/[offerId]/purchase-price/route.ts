import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ offerId: string }> }
) {
  try {
    const { offerId } = await params;
    const body = await request.json();
    const { purchasePrice, taxRate } = body;

    // Validate input
    if (purchasePrice !== null && (typeof purchasePrice !== 'number' || purchasePrice < 0)) {
      return NextResponse.json(
        { error: 'Invalid purchase price' },
        { status: 400 }
      );
    }

    if (taxRate !== null && (typeof taxRate !== 'number' || taxRate < 0 || taxRate > 100)) {
      return NextResponse.json(
        { error: 'Invalid tax rate' },
        { status: 400 }
      );
    }

    // Update offer
    const updated = await prisma.offer.update({
      where: { id: offerId },
      data: {
        purchasePrice: purchasePrice,
        taxRate: taxRate ?? 23,
      },
      select: {
        id: true,
        name: true,
        purchasePrice: true,
        taxRate: true,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Update purchase price error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update purchase price' },
      { status: 500 }
    );
  }
}
