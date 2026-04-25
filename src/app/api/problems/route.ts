import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { syncProblems } from '@/lib/problemAnalysis';
import { startOfMonth, endOfMonth } from 'date-fns';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const status = searchParams.get('status') ?? undefined;

    const problems = await prisma.problem.findMany({
      where: status ? { status } : undefined,
      include: {
        offer: {
          select: { id: true, name: true, price: true, imageUrl: true },
        },
      },
      orderBy: [
        { status: 'asc' }, // OPEN first
        { severity: 'desc' }, // HIGH severity first
        { detectedAt: 'desc' },
      ],
    });

    // Group by type
    const grouped = problems.reduce((acc, problem) => {
      if (!acc[problem.type]) {
        acc[problem.type] = [];
      }
      acc[problem.type].push(problem);
      return acc;
    }, {} as Record<string, typeof problems>);

    return NextResponse.json({ problems, grouped });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch problems' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, problemId } = body;

    if (action === 'sync') {
      // Sync problems for current month
      const now = new Date();
      const result = await syncProblems(startOfMonth(now), endOfMonth(now));
      return NextResponse.json(result);
    }

    if (action === 'dismiss' && problemId) {
      const problem = await prisma.problem.update({
        where: { id: parseInt(problemId) },
        data: {
          status: 'DISMISSED',
          dismissedAt: new Date(),
        },
      });
      return NextResponse.json({ problem });
    }

    if (action === 'reopen' && problemId) {
      const problem = await prisma.problem.update({
        where: { id: parseInt(problemId) },
        data: {
          status: 'OPEN',
          dismissedAt: null,
          resolvedAt: null,
        },
      });
      return NextResponse.json({ problem });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to process request' },
      { status: 500 }
    );
  }
}
