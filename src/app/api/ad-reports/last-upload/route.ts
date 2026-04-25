import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const lastUpload = await prisma.adReportUpload.findFirst({
      orderBy: { uploadedAt: 'desc' },
    });

    if (!lastUpload) {
      return NextResponse.json(null);
    }

    return NextResponse.json({
      filename: lastUpload.filename,
      startDate: lastUpload.startDate?.toISOString() || null,
      endDate: lastUpload.endDate?.toISOString() || null,
      uploadedAt: lastUpload.uploadedAt.toISOString(),
      itemCount: lastUpload.itemCount,
      matchedCount: lastUpload.matchedCount,
    });
  } catch (error) {
    console.error('Error fetching last upload:', error);
    return NextResponse.json(null);
  }
}
