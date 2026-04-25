import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { parseAdReportXlsx, fuzzyMatch } from '@/lib/adReports/parser';

export const dynamic = 'force-dynamic';

// Extract dates from filename.
// Supports ISO format: 2024-01-01 (e.g. "report_2024-01-01_2024-01-31.xlsx")
// Supports Polish format: 01.02.2026 (e.g. "statystyki_oferty-01.02.2026-24.02.2026.xlsx")
function extractDatesFromFilename(filename: string): { startDate: Date | null; endDate: Date | null } {
  // ISO: YYYY-MM-DD
  const isoPattern = /(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})/;
  const isoMatch = filename.match(isoPattern);
  if (isoMatch) {
    return {
      startDate: new Date(isoMatch[1]),
      endDate: new Date(isoMatch[2]),
    };
  }

  // Polish: DD.MM.YYYY
  const plPattern = /(\d{2})\.(\d{2})\.(\d{4}).*?(\d{2})\.(\d{2})\.(\d{4})/;
  const plMatch = filename.match(plPattern);
  if (plMatch) {
    return {
      startDate: new Date(`${plMatch[3]}-${plMatch[2]}-${plMatch[1]}`),
      endDate: new Date(`${plMatch[6]}-${plMatch[5]}-${plMatch[4]}`),
    };
  }

  return { startDate: null, endDate: null };
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    const buffer = await file.arrayBuffer();
    const rows = parseAdReportXlsx(buffer);

    if (rows.length === 0) {
      return NextResponse.json({ error: 'No data found in file' }, { status: 400 });
    }

    // Extract dates from filename BEFORE the loop so we can use them as fallback reportDate
    const { startDate, endDate } = extractDatesFromFilename(file.name);
    // Rows without a per-row date get the file's start date (so period filtering works correctly)
    const fallbackDate = startDate ?? new Date();

    // Wipe existing AdReports for this period before inserting — prevents duplicates from
    // re-uploads and cleans up old records that were stored with wrong dates (e.g. today's date)
    if (startDate && endDate) {
      const periodEndInclusive = new Date(endDate.getTime() + 86400000 - 1);
      await prisma.adReport.deleteMany({
        where: { reportDate: { gte: startDate, lte: periodEndInclusive } },
      });
    }

    // Get all offers for fuzzy matching
    const offers = await prisma.offer.findMany({
      select: { id: true, name: true },
    });

    let imported = 0;
    let matched = 0;

    for (const row of rows) {
      const reportDate = row.reportDate ?? fallbackDate;
      let offerId: string | null = null;

      // If we have direct offerId from file (Allegro Ads export), use it
      if (row.offerId) {
        const offer = offers.find((o) => o.id === row.offerId);
        if (offer) {
          offerId = offer.id;
          matched++;
        }
      } else {
        // Fallback: Try fuzzy match by name
        let bestMatch: { id: string; score: number } | null = null;

        for (const offer of offers) {
          const score = fuzzyMatch(row.offerName, offer.name);
          if (score >= 0.5 && (!bestMatch || score > bestMatch.score)) {
            bestMatch = { id: offer.id, score };
          }
        }

        if (bestMatch) {
          offerId = bestMatch.id;
          matched++;
        }
      }

      await prisma.adReport.upsert({
        where: { offerName_reportDate: { offerName: row.offerName, reportDate } },
        create: {
          offerId,
          offerName: row.offerName,
          clicks: row.clicks,
          impressions: row.impressions,
          cost: row.cost,
          sales: row.sales,
          roas: row.roas,
          reportDate,
        },
        update: {
          offerId,
          clicks: row.clicks,
          impressions: row.impressions,
          cost: row.cost,
          sales: row.sales,
          roas: row.roas,
        },
      });

      imported++;
    }

    // Save upload info
    await prisma.adReportUpload.create({
      data: {
        filename: file.name,
        startDate,
        endDate,
        itemCount: imported,
        matchedCount: matched,
      },
    });

    return NextResponse.json({ imported, matched, total: rows.length });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Upload failed' },
      { status: 500 }
    );
  }
}
