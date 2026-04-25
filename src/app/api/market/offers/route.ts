import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const offers = await prisma.offer.findMany({
    where: { status: 'ACTIVE' },
    select: {
      id: true,
      name: true,
      price: true,
      purchasePrice: true,
      deliveryPrice: true,
      categoryId: true,
    },
    orderBy: { name: 'asc' },
  });

  return NextResponse.json(offers);
}
