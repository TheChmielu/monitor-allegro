import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { startOfMonth, endOfMonth, parseISO } from 'date-fns';

export const dynamic = 'force-dynamic';

// Expert model interface with all metrics
interface AdsMetrics {
  // Raw data
  revenue: number;        // R - przychód z Ads
  cost: number;           // C - koszt Ads
  margin: number;         // Zysk w PLN (przed Ads)
  marginPct: number;      // M - marża % (przed Ads)
  quantity: number;       // U - sztuki
  clicks: number;         // K - kliknięcia
  impressions: number;    // I - wyświetlenia

  // Calculated KPIs
  acos: number;           // C / R
  roas: number;           // R / C
  profitAfterAds: number; // R*M - C
  marginAfterAds: number; // (R*M - C) / R
  breakEvenAcos: number;  // M (as decimal)
  conversionRate: number; // U / K (CR)
}

interface AdsRecommendation {
  offerId: string;
  offerName: string;
  action: 'DISABLE' | 'REDUCE' | 'MAINTAIN' | 'SCALE' | 'TEST';
  reason: string;
  recommendation: string; // Konkretna akcja do wykonania
  metrics: AdsMetrics;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const startParam = searchParams.get('start');
    const endParam = searchParams.get('end');

    const now = new Date();
    const periodStart = startParam ? parseISO(startParam) : startOfMonth(now);
    const periodEnd = endParam ? parseISO(endParam + 'T23:59:59.999') : endOfMonth(now);

    const recommendations: AdsRecommendation[] = [];

    // Get all margin snapshots for the period
    const snapshots = await prisma.marginSnapshot.findMany({
      where: { periodStart, periodEnd },
      include: {
        offer: {
          select: { id: true, name: true, status: true },
        },
      },
    });

    const activeSnapshots = snapshots.filter(s => s.offer.status === 'ACTIVE');
    const activeOfferIds = activeSnapshots.map(s => s.offer.id);

    // Batch fetch AdReports for all active offers (eliminates N+1)
    const allAdReports = await prisma.adReport.findMany({
      where: {
        offerId: { in: activeOfferIds },
        reportDate: { gte: periodStart, lte: periodEnd },
      },
    });
    const adReportsByOfferId = new Map<string, typeof allAdReports>();
    for (const report of allAdReports) {
      if (!report.offerId) continue;
      if (!adReportsByOfferId.has(report.offerId)) adReportsByOfferId.set(report.offerId, []);
      adReportsByOfferId.get(report.offerId)!.push(report);
    }

    // Batch fetch OrderItem quantities for all active offers (eliminates N+1)
    const allOrderItems = await prisma.orderItem.findMany({
      where: {
        offerId: { in: activeOfferIds },
        order: {
          paidAt: { gte: periodStart, lte: periodEnd },
          totalAmount: { gt: 0 },
        },
      },
      select: { offerId: true, quantity: true },
    });
    const quantityByOfferId = new Map<string, number>();
    for (const item of allOrderItems) {
      quantityByOfferId.set(item.offerId, (quantityByOfferId.get(item.offerId) ?? 0) + item.quantity);
    }

    for (const snapshot of activeSnapshots) {
      const { offer } = snapshot;

      // Get ads data from pre-fetched AdReports
      const adReports = adReportsByOfferId.get(offer.id) ?? [];

      // Aggregate ads data
      const adsData = adReports.reduce(
        (acc, r) => ({
          cost: acc.cost + r.cost,
          sales: acc.sales + r.sales,
          clicks: acc.clicks + r.clicks,
          impressions: acc.impressions + r.impressions,
        }),
        { cost: 0, sales: 0, clicks: 0, impressions: 0 }
      );

      // Skip offers without ads
      if (adsData.cost === 0) continue;

      const quantity = quantityByOfferId.get(offer.id) ?? 0;

      // Calculate all metrics according to expert model
      const R = adsData.sales; // Revenue from Ads
      const C = adsData.cost;  // Cost
      const M = snapshot.marginPct / 100; // Margin as decimal
      const U = quantity; // Units
      const K = adsData.clicks; // Clicks
      const I = adsData.impressions;

      const acos = R > 0 ? C / R : 0;
      const roas = C > 0 ? R / C : 0;
      const profitAfterAds = R * M - C;
      const marginAfterAds = R > 0 ? (R * M - C) / R : 0;
      const breakEvenAcos = M;
      // CR: UWAGA - quantity zawiera WSZYSTKIE zamówienia (organic + ads), więc CR jest approx/diagnostyczny
      const conversionRate = K > 0 ? U / K : 0;

      const metrics: AdsMetrics = {
        revenue: R,
        cost: C,
        margin: snapshot.margin,
        marginPct: snapshot.marginPct,
        quantity: U,
        clicks: K,
        impressions: I,
        acos,
        roas,
        profitAfterAds,
        marginAfterAds: marginAfterAds * 100, // as percentage
        breakEvenAcos,
        conversionRate: conversionRate * 100, // as percentage
      };

      // DECISION TREE - Expert Model Rules

      // 1. TEST - Za mało danych
      if ((C < 15 && K < 20) || (R === 0 && K < 30)) {
        recommendations.push({
          offerId: offer.id,
          offerName: offer.name,
          action: 'TEST',
          reason: C < 15 && K < 20
            ? `Za mało danych: ${C.toFixed(2)} zł, ${K} kliknięć`
            : `Brak sprzedaży przy ${K} kliknięciach - jeszcze za wcześnie`,
          recommendation: 'Utrzymaj niski CPC i minimalny budżet. Zbieraj dane (min. 30 kliknięć).',
          metrics,
        });
        continue;
      }

      // 2. DISABLE - Twardo źle
      // A. Masz sprzedaż ale tracisz pieniądze
      if (R > 0 && profitAfterAds < 0) {
        // STOP twardo: (ACOS >= 1.3x BE + min. 30 kliknięć) LUB strata <= -20 zł
        if ((acos >= 1.3 * M && K >= 30) || profitAfterAds <= -20) {
          recommendations.push({
            offerId: offer.id,
            offerName: offer.name,
            action: 'DISABLE',
            reason: `Tracisz ${Math.abs(profitAfterAds).toFixed(2)} zł. ACOS ${(acos * 100).toFixed(1)}% >> BE ${(M * 100).toFixed(1)}%`,
            recommendation: 'STOP NA TWARDO. ACOS >= 1.3x BE + dość danych lub duża strata - nie da się uratować optymalizacją.',
            metrics,
          });
        } else {
          // STOP miękki: tylko trochę > BE lub mało danych
          recommendations.push({
            offerId: offer.id,
            offerName: offer.name,
            action: 'DISABLE',
            reason: `Tracisz ${Math.abs(profitAfterAds).toFixed(2)} zł. ACOS ${(acos * 100).toFixed(1)}% nieznacznie > BE ${(M * 100).toFixed(1)}% (lub mało danych)`,
            recommendation: 'TEST z bardzo niskim CPC (-30%) i minimalnym budżetem. Jeśli w 7 dni nie wyjdzie na plus → STOP.',
            metrics,
          });
        }
        continue;
      }

      // B. Dużo klików, zero sprzedaży
      if (R === 0 && (K >= 60 || C >= 50)) {
        recommendations.push({
          offerId: offer.id,
          offerName: offer.name,
          action: 'DISABLE',
          reason: `${K} kliknięć, ${C.toFixed(2)} zł wydane - ZERO sprzedaży`,
          recommendation: 'STOP. Problem z listingiem: zdjęcia, tytuł, cena vs konkurencja.',
          metrics,
        });
        continue;
      }

      // 3. REDUCE - Zarabia za mało / ryzykowne
      // A. Marża po Ads < 5%
      if (R > 0 && profitAfterAds > 0 && marginAfterAds < 0.05) {
        recommendations.push({
          offerId: offer.id,
          offerName: offer.name,
          action: 'REDUCE',
          reason: `Marża po Ads tylko ${(marginAfterAds * 100).toFixed(1)}% - za niska`,
          recommendation: 'Budżet -30% do -40%, CPC -15%. Popraw listing lub zwiększ cenę. Obserwuj 3-5 dni.',
          metrics,
        });
        continue;
      }

      // B. ACOS blisko break-even (>= 80% marży)
      if (R > 0 && acos >= 0.8 * M) {
        // Duży obrót + wysokie CR → tnij CPC, nie budżet
        if (R > 500 && conversionRate > 0.10) {
          recommendations.push({
            offerId: offer.id,
            offerName: offer.name,
            action: 'REDUCE',
            reason: `ACOS ${(acos * 100).toFixed(1)}% blisko BE ${(M * 100).toFixed(1)}%, ale wysokie CR ${(conversionRate * 100).toFixed(1)}%`,
            recommendation: 'CPC -10% do -15%, Budżet -20% do -30%. Wysokie CR → rozważ +2-3% ceny (rynek przyjmie).',
            metrics,
          });
        } else {
          // Standardowy REDUCE
          recommendations.push({
            offerId: offer.id,
            offerName: offer.name,
            action: 'REDUCE',
            reason: `ACOS ${(acos * 100).toFixed(1)}% blisko BE ${(M * 100).toFixed(1)}%`,
            recommendation: 'Budżet -20% do -30%, CPC -10%. Ryzyko przekroczenia break-even.',
            metrics,
          });
        }
        continue;
      }

      // 4. SCALE - Rakieta! 🚀
      // ACOS <= 50% marży + zysk >= 20 zł
      if (
        R > 0 &&
        acos <= 0.5 * M &&
        profitAfterAds >= 20
      ) {
        // SCALE twardo: duża próbka (>= 50 klików) + spory zysk (>= 50 zł)
        if (K >= 50 && profitAfterAds >= 50) {
          recommendations.push({
            offerId: offer.id,
            offerName: offer.name,
            action: 'SCALE',
            reason: `ACOS ${(acos * 100).toFixed(1)}% << marża ${(M * 100).toFixed(1)}%, zysk ${profitAfterAds.toFixed(2)} zł, ${K} klików`,
            recommendation: 'SKALUJ TWARDO: Budżet +20% co 2-3 dni. Duża próbka + wysoki zysk = stabilny wynik.',
            metrics,
          });
        } else {
          // SCALE ostrożnie: mała próbka
          recommendations.push({
            offerId: offer.id,
            offerName: offer.name,
            action: 'SCALE',
            reason: `ACOS ${(acos * 100).toFixed(1)}% << marża ${(M * 100).toFixed(1)}%, zysk ${profitAfterAds.toFixed(2)} zł, ale tylko ${K} klików`,
            recommendation: 'SKALUJ OSTROŻNIE: Budżet +10%, obserwuj ACOS. Mała próbka - wynik może się zmienić.',
            metrics,
          });
        }
        continue;
      }

      // 5. MAINTAIN - Zdrowo, ale nie rakieta
      if (
        R > 0 &&
        acos >= 0.5 * M &&
        acos < 0.8 * M &&
        profitAfterAds >= 0
      ) {
        // Duża skala → optymalizuj
        if (K > 300) {
          recommendations.push({
            offerId: offer.id,
            offerName: offer.name,
            action: 'MAINTAIN',
            reason: `Zdrowo: ACOS ${(acos * 100).toFixed(1)}%, zysk ${profitAfterAds.toFixed(2)} zł, duża skala (${K} klików)`,
            recommendation: 'UTRZYMAJ + OPTYMALIZUJ: CPC -5%, dopracuj listing/zdjęcia. Duża skala → poprawki efektywności, nie budżetu.',
            metrics,
          });
        } else {
          // Standardowy MAINTAIN
          recommendations.push({
            offerId: offer.id,
            offerName: offer.name,
            action: 'MAINTAIN',
            reason: `Zdrowo: ACOS ${(acos * 100).toFixed(1)}%, zysk ${profitAfterAds.toFixed(2)} zł`,
            recommendation: 'Bez zmian. Opcjonalnie +10% budżetu jeśli kampania się dusi (limity).',
            metrics,
          });
        }
      }
    }

    // Separate by action and sort
    const disableRecs = recommendations
      .filter(r => r.action === 'DISABLE')
      .sort((a, b) => b.metrics.cost - a.metrics.cost);

    const reduceRecs = recommendations
      .filter(r => r.action === 'REDUCE')
      .sort((a, b) => a.metrics.marginAfterAds - b.metrics.marginAfterAds);

    const maintainRecs = recommendations
      .filter(r => r.action === 'MAINTAIN')
      .sort((a, b) => b.metrics.profitAfterAds - a.metrics.profitAfterAds);

    const scaleRecs = recommendations
      .filter(r => r.action === 'SCALE')
      .sort((a, b) => b.metrics.profitAfterAds - a.metrics.profitAfterAds);

    const testRecs = recommendations
      .filter(r => r.action === 'TEST')
      .sort((a, b) => b.metrics.clicks - a.metrics.clicks);

    return NextResponse.json({
      disable: disableRecs,
      reduce: reduceRecs,
      maintain: maintainRecs,
      scale: scaleRecs,
      test: testRecs,
      summary: {
        totalDisable: disableRecs.length,
        totalReduce: reduceRecs.length,
        totalMaintain: maintainRecs.length,
        totalScale: scaleRecs.length,
        totalTest: testRecs.length,
        potentialSavings: disableRecs.reduce((sum, r) => sum + r.metrics.cost, 0),
        potentialReduceSavings: reduceRecs.reduce((sum, r) => sum + r.metrics.cost * 0.5, 0),
        scaleOpportunity: scaleRecs.reduce((sum, r) => sum + r.metrics.profitAfterAds, 0),
      },
    });
  } catch (error) {
    console.warn('⚠️ Ads recommendations prerender warning (DYNAMIC_SERVER_USAGE):', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to generate recommendations' },
      { status: 500 }
    );
  }
}
