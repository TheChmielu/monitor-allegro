import { prisma } from '@/lib/db';
import { startOfMonth, endOfMonth } from 'date-fns';

export type ProblemType =
  | 'NEGATIVE_MARGIN'
  | 'LOW_MARGIN'
  | 'HIGH_FEES'
  | 'HIGH_ADS_COST'
  | 'NO_SALES'
  | 'LOW_STOCK'
  | 'NO_PURCHASE_PRICE'
  | 'HIGH_RETURN_RATE'
  | 'WRONG_CATEGORY';

export type ProblemSeverity = 'HIGH' | 'MEDIUM' | 'LOW';

export interface DetectedProblem {
  offerId: string;
  type: ProblemType;
  severity: ProblemSeverity;
  title: string;
  description: string;
  value?: number;
}

export async function detectProblems(periodStart?: Date, periodEnd?: Date): Promise<DetectedProblem[]> {
  const now = new Date();
  const start = periodStart ?? startOfMonth(now);
  const end = periodEnd ?? endOfMonth(now);

  const problems: DetectedProblem[] = [];

  // Get all margin snapshots for the period
  const snapshots = await prisma.marginSnapshot.findMany({
    where: {
      periodStart: start,
      periodEnd: end,
    },
    include: {
      offer: {
        select: {
          id: true,
          name: true,
          price: true,
          stock: true,
          status: true,
          purchasePrice: true,
        },
      },
    },
  });

  for (const snapshot of snapshots) {
    const { offer } = snapshot;

    // Skip inactive/ended offers — only report problems on currently active listings
    if (offer.status !== 'ACTIVE') continue;

    // PROBLEM 1: Negative margin (CRITICAL)
    if (snapshot.margin < 0) {
      problems.push({
        offerId: offer.id,
        type: 'NEGATIVE_MARGIN',
        severity: 'HIGH',
        title: 'Ujemna marża',
        description: `Oferta generuje stratę ${snapshot.margin.toFixed(2)} zł (marża: ${snapshot.marginPct.toFixed(1)}%)`,
        value: snapshot.marginPct,
      });
    }
    // PROBLEM 2: Low margin (< 10%)
    else if (snapshot.marginPct < 10 && snapshot.revenue > 0) {
      problems.push({
        offerId: offer.id,
        type: 'LOW_MARGIN',
        severity: snapshot.marginPct < 5 ? 'HIGH' : 'MEDIUM',
        title: 'Niska marża',
        description: `Marża tylko ${snapshot.marginPct.toFixed(1)}% (${snapshot.margin.toFixed(2)} zł)`,
        value: snapshot.marginPct,
      });
    }

    // PROBLEM 3: High fees relative to revenue (> 20%)
    const feeRatio = snapshot.revenue > 0 ? (snapshot.fees / snapshot.revenue) * 100 : 0;
    if (feeRatio > 20 && snapshot.revenue > 0) {
      problems.push({
        offerId: offer.id,
        type: 'HIGH_FEES',
        severity: feeRatio > 35 ? 'HIGH' : 'MEDIUM',
        title: 'Wysokie opłaty Allegro',
        description: `Opłaty stanowią ${feeRatio.toFixed(1)}% przychodu (${snapshot.fees.toFixed(2)} zł z ${snapshot.revenue.toFixed(2)} zł)`,
        value: feeRatio,
      });
    }

    // PROBLEM 4: High ads cost relative to revenue (> 15%)
    // Get ads cost from AdReports
    const adReports = await prisma.adReport.findMany({
      where: {
        offerId: offer.id,
        reportDate: { gte: start, lte: end },
      },
    });
    const adsCost = adReports.reduce((sum, r) => sum + r.cost, 0);
    const adsRatio = snapshot.revenue > 0 ? (adsCost / snapshot.revenue) * 100 : 0;

    if (adsRatio > 15 && adsCost > 0) {
      problems.push({
        offerId: offer.id,
        type: 'HIGH_ADS_COST',
        severity: adsRatio > 25 ? 'HIGH' : 'MEDIUM',
        title: 'Wysokie koszty reklam',
        description: `Reklamy stanowią ${adsRatio.toFixed(1)}% przychodu (${adsCost.toFixed(2)} zł z ${snapshot.revenue.toFixed(2)} zł)`,
        value: adsRatio,
      });
    }

    // PROBLEM 5: No sales in period (but offer is active)
    if (snapshot.revenue === 0 && offer.status === 'ACTIVE') {
      problems.push({
        offerId: offer.id,
        type: 'NO_SALES',
        severity: 'LOW',
        title: 'Brak sprzedaży',
        description: `Oferta aktywna ale brak sprzedaży w okresie`,
        value: 0,
      });
    }

    // PROBLEM 6: Low stock (< 5 units)
    if (offer.stock < 5 && offer.stock > 0 && offer.status === 'ACTIVE') {
      problems.push({
        offerId: offer.id,
        type: 'LOW_STOCK',
        severity: offer.stock < 2 ? 'MEDIUM' : 'LOW',
        title: 'Niski stan magazynowy',
        description: `Pozostało tylko ${offer.stock} szt.`,
        value: offer.stock,
      });
    }

    // PROBLEM 7: No purchase price set
    if (!offer.purchasePrice || offer.purchasePrice === 0) {
      problems.push({
        offerId: offer.id,
        type: 'NO_PURCHASE_PRICE',
        severity: 'LOW',
        title: 'Brak ceny zakupu',
        description: `Nie można dokładnie obliczyć marży bez ceny zakupu`,
        value: 0,
      });
    }

    // PROBLEM 8: High return rate (check for REF entries)
    const refunds = await prisma.billingEntry.findMany({
      where: {
        offerId: offer.id,
        type: 'REF',
        occurredAt: { gte: start, lte: end },
      },
    });

    const orders = await prisma.orderItem.aggregate({
      _count: true,
      where: {
        offerId: offer.id,
        order: { paidAt: { gte: start, lte: end } },
      },
    });

    const returnRate = orders._count > 0 ? (refunds.length / orders._count) * 100 : 0;
    if (returnRate > 20 && refunds.length > 0) {
      problems.push({
        offerId: offer.id,
        type: 'HIGH_RETURN_RATE',
        severity: returnRate > 40 ? 'HIGH' : 'MEDIUM',
        title: 'Wysoki wskaźnik zwrotów',
        description: `${refunds.length} zwrotów z ${orders._count} zamówień (${returnRate.toFixed(1)}%)`,
        value: returnRate,
      });
    }
  }

  // PROBLEM 9+: Check ALL active offers for problems that don't require a snapshot
  // (LOW_STOCK, NO_PURCHASE_PRICE, NO_SALES apply even without monthly activity)
  const snapshotOfferIds = new Set(snapshots.map(s => s.offerId));

  const allActiveOffers = await prisma.offer.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, stock: true, purchasePrice: true },
  });

  for (const offer of allActiveOffers) {
    const hasSnapshot = snapshotOfferIds.has(offer.id);

    // NO_SALES: active offer with no snapshot (no sales or linked billing) in the period
    if (!hasSnapshot) {
      problems.push({
        offerId: offer.id,
        type: 'NO_SALES',
        severity: 'LOW',
        title: 'Brak sprzedaży',
        description: 'Oferta aktywna ale brak sprzedaży w okresie',
        value: 0,
      });
    }

    // LOW_STOCK: check regardless of snapshot
    if (offer.stock < 5 && offer.stock > 0) {
      // Only add if not already added by snapshot loop
      if (!hasSnapshot) {
        problems.push({
          offerId: offer.id,
          type: 'LOW_STOCK',
          severity: offer.stock < 2 ? 'MEDIUM' : 'LOW',
          title: 'Niski stan magazynowy',
          description: `Pozostało tylko ${offer.stock} szt.`,
          value: offer.stock,
        });
      }
    }

    // NO_PURCHASE_PRICE: check regardless of snapshot
    if (!offer.purchasePrice || offer.purchasePrice === 0) {
      // Only add if not already added by snapshot loop
      if (!hasSnapshot) {
        problems.push({
          offerId: offer.id,
          type: 'NO_PURCHASE_PRICE',
          severity: 'LOW',
          title: 'Brak ceny zakupu',
          description: 'Nie można dokładnie obliczyć marży bez ceny zakupu',
          value: 0,
        });
      }
    }
  }

  // PROBLEM (WRONG_CATEGORY): Inconsistent categories for same EAN
  // Find all EANs that have multiple offers with different categories
  const offersWithEan = await prisma.offer.findMany({
    where: {
      ean: { not: null },
      categoryId: { not: null }, // Only offers with categories
      status: 'ACTIVE',
    },
    select: {
      id: true,
      name: true,
      ean: true,
      categoryId: true,
    },
  });

  // Group by EAN
  const eanGroups = new Map<string, Array<{ id: string; name: string; categoryId: string }>>();
  for (const offer of offersWithEan) {
    if (!offer.ean || !offer.categoryId) continue;

    if (!eanGroups.has(offer.ean)) {
      eanGroups.set(offer.ean, []);
    }
    eanGroups.get(offer.ean)!.push({
      id: offer.id,
      name: offer.name,
      categoryId: offer.categoryId,
    });
  }

  // Find EANs with inconsistent categories
  for (const [ean, offers] of Array.from(eanGroups.entries())) {
    if (offers.length < 2) continue; // Skip if only one offer

    const categories = new Set(offers.map(o => o.categoryId));
    if (categories.size > 1) {
      // Inconsistent categories found - determine the most common one
      const categoryCounts = new Map<string, number>();
      for (const offer of offers) {
        categoryCounts.set(offer.categoryId, (categoryCounts.get(offer.categoryId) || 0) + 1);
      }

      // Find the most common category
      let mostCommonCategory = '';
      let maxCount = 0;
      for (const [catId, count] of Array.from(categoryCounts.entries())) {
        if (count > maxCount) {
          maxCount = count;
          mostCommonCategory = catId;
        }
      }

      // Add problem for offers with non-standard category
      for (const offer of offers) {
        if (offer.categoryId !== mostCommonCategory) {
          problems.push({
            offerId: offer.id,
            type: 'WRONG_CATEGORY',
            severity: 'MEDIUM',
            title: 'Niespójna kategoria',
            description: `Ten sam produkt (EAN: ${ean}) jest w różnych kategoriach. ${offers.length - 1} innych ofert z tym EAN jest w innej kategorii.`,
            value: offers.length,
          });
        }
      }
    }
  }

  return problems;
}

export async function syncProblems(periodStart?: Date, periodEnd?: Date): Promise<{ detected: number; resolved: number }> {
  const now = new Date();
  const start = periodStart ?? startOfMonth(now);
  const end = periodEnd ?? endOfMonth(now);

  // Check if there are any margin snapshots for this period before running detection.
  // If no snapshots exist, skip the resolution step to avoid wiping problems due to missing data.
  const snapshotCount = await prisma.marginSnapshot.count({ where: { periodStart: start, periodEnd: end } });
  if (snapshotCount === 0) {
    return { detected: 0, resolved: 0 };
  }

  const detectedProblems = await detectProblems(periodStart, periodEnd);

  let detectedCount = 0;
  let resolvedCount = 0;

  // Create or update detected problems
  for (const problem of detectedProblems) {
    // Check if similar problem already exists and is open
    const existing = await prisma.problem.findFirst({
      where: {
        offerId: problem.offerId,
        type: problem.type,
        status: { in: ['OPEN', 'DISMISSED'] },
      },
    });

    if (existing) {
      // Update existing problem
      await prisma.problem.update({
        where: { id: existing.id },
        data: {
          severity: problem.severity,
          title: problem.title,
          description: problem.description,
          value: problem.value,
          lastCheckedAt: now,
          // If it was dismissed, reopen it
          status: existing.status === 'DISMISSED' ? 'OPEN' : existing.status,
          dismissedAt: existing.status === 'DISMISSED' ? null : existing.dismissedAt,
        },
      });
    } else {
      // Create new problem
      await prisma.problem.create({
        data: {
          offerId: problem.offerId,
          type: problem.type,
          severity: problem.severity,
          title: problem.title,
          description: problem.description,
          value: problem.value,
          status: 'OPEN',
        },
      });
      detectedCount++;
    }
  }

  // Check if any open problems are now resolved
  const openProblems = await prisma.problem.findMany({
    where: { status: 'OPEN' },
  });

  const detectedProblemKeys = new Set(
    detectedProblems.map((p) => `${p.offerId}:${p.type}`)
  );

  for (const problem of openProblems) {
    const key = `${problem.offerId}:${problem.type}`;
    if (!detectedProblemKeys.has(key)) {
      // Problem no longer detected - mark as resolved
      await prisma.problem.update({
        where: { id: problem.id },
        data: {
          status: 'RESOLVED',
          resolvedAt: now,
          lastCheckedAt: now,
        },
      });
      resolvedCount++;
    } else {
      // Still exists, update lastCheckedAt
      await prisma.problem.update({
        where: { id: problem.id },
        data: { lastCheckedAt: now },
      });
    }
  }

  return { detected: detectedCount, resolved: resolvedCount };
}
