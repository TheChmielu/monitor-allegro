import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

interface ScoreInput {
  purchasePrice: number;
  sellingPrice: number;
  allegroCommissionPct: number;
  deliveryCost: number;
  top3MonthlySales: number;
  offerCount: number;
  priceMedian: number;
  isComplementary: boolean;
}

export async function POST(request: NextRequest) {
  try {
    const body: ScoreInput = await request.json();
    const {
      purchasePrice,
      sellingPrice,
      allegroCommissionPct,
      deliveryCost,
      top3MonthlySales,
      offerCount,
      priceMedian,
      isComplementary,
    } = body;

    // --- Margin calculation ---
    const commission = sellingPrice * (allegroCommissionPct / 100);
    const marginPLN = sellingPrice - purchasePrice - deliveryCost - commission;
    const marginPct = sellingPrice > 0 ? (marginPLN / sellingPrice) * 100 : 0;
    const beAcos = marginPct; // break-even ACOS equals gross margin %

    // --- Historical ACOS from AdReport DB (average across all offers) ---
    const adReports = await prisma.adReport.findMany({
      where: { cost: { gt: 0 }, sales: { gt: 0 } },
      select: { cost: true, sales: true },
    });
    let historicalAcos: number | null = null;
    if (adReports.length > 0) {
      const totalCost = adReports.reduce((s, r) => s + r.cost, 0);
      const totalSales = adReports.reduce((s, r) => s + r.sales, 0);
      historicalAcos = totalSales > 0 ? (totalCost / totalSales) * 100 : null;
    }

    // --- FILTR 1: Demand (0–5 pts) ---
    let demandScore = 0;
    if (top3MonthlySales >= 100) demandScore = 5;
    else if (top3MonthlySales >= 20) demandScore = 3;
    // < 20 → 0

    // --- FILTR 2: Competition (0–5 pts) ---
    let competitionScore = 0;
    if (offerCount < 30) competitionScore = 5;
    else if (offerCount <= 100) competitionScore = 4;
    else if (offerCount <= 250) competitionScore = 2;
    // > 250 → 0

    let competitionPenalty = 0;
    if (priceMedian > 0 && sellingPrice > priceMedian * 1.10) {
      competitionPenalty = -2;
    }

    // --- FILTR 3: Profitability (0–5 pts) ---
    let profitabilityScore = 0;
    if (beAcos >= 15) profitabilityScore = 5;
    else if (beAcos >= 8) profitabilityScore = 3;
    // < 8 → 0

    let profitabilityPenalty = 0;
    if (historicalAcos !== null && historicalAcos > beAcos) {
      profitabilityPenalty = -3;
    }

    // Complementary product bonus
    const complementaryBonus = isComplementary ? 2 : 0;

    const totalScore =
      demandScore +
      competitionScore + competitionPenalty +
      profitabilityScore + profitabilityPenalty +
      complementaryBonus;

    let classification: 'NO_ADS' | 'TEST' | 'SCALE';
    let classificationLabel: string;
    if (totalScore <= 6) {
      classification = 'NO_ADS';
      classificationLabel = 'NIE REKLAMOWAĆ';
    } else if (totalScore <= 10) {
      classification = 'TEST';
      classificationLabel = 'TEST 20–30 zł/dzień';
    } else {
      classification = 'SCALE';
      classificationLabel = 'PEŁNY TEST + skalowanie';
    }

    // --- Simulation ---
    // Estimated monthly revenue = (top3 sales / 3) * sellingPrice  (we assume 1/3 market share potential)
    const estimatedMonthlyRevenue = (top3MonthlySales / 3) * sellingPrice;

    const simulation = [10, 15, 20].map((acosPct) => {
      const adCost = estimatedMonthlyRevenue * (acosPct / 100);
      const grossProfit = estimatedMonthlyRevenue * (marginPct / 100);
      const netProfit = grossProfit - adCost;
      const maxBudget = estimatedMonthlyRevenue * (beAcos / 100);
      return {
        acos: acosPct,
        monthlyAdCost: Math.round(adCost * 100) / 100,
        monthlyProfit: Math.round(netProfit * 100) / 100,
        maxMonthlyBudget: Math.round(maxBudget * 100) / 100,
        profitable: netProfit > 0,
      };
    });

    // --- Risk flags ---
    const risks: string[] = [];
    if (marginPct < 15) risks.push('Niska marża (< 15%)');
    if (priceMedian > 0 && sellingPrice > priceMedian * 1.10) risks.push('Cena powyżej mediany rynku o >10%');
    if (top3MonthlySales < 20) risks.push('Niski popyt (top 3 sprzedaje < 20 szt/mies)');
    if (offerCount > 250) risks.push('Wysoka konkurencja (> 250 ofert)');
    if (beAcos < 8) risks.push('BE ACOS < 8% — bardzo mała przestrzeń na reklamy');
    if (historicalAcos !== null && historicalAcos > beAcos) {
      risks.push(`Historyczny ACOS (${historicalAcos.toFixed(1)}%) przekracza BE ACOS (${beAcos.toFixed(1)}%)`);
    }

    return NextResponse.json({
      score: totalScore,
      classification,
      classificationLabel,
      scores: {
        demand: demandScore,
        competition: competitionScore,
        competitionPenalty,
        profitability: profitabilityScore,
        profitabilityPenalty,
        complementaryBonus,
      },
      margins: {
        commissionPLN: Math.round(commission * 100) / 100,
        marginPLN: Math.round(marginPLN * 100) / 100,
        marginPct: Math.round(marginPct * 10) / 10,
        beAcos: Math.round(beAcos * 10) / 10,
        historicalAcos: historicalAcos !== null ? Math.round(historicalAcos * 10) / 10 : null,
      },
      simulation,
      risks,
      estimatedMonthlyRevenue: Math.round(estimatedMonthlyRevenue * 100) / 100,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Błąd obliczania wyniku' },
      { status: 500 }
    );
  }
}
