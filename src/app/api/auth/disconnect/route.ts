import { NextResponse } from 'next/server';
import { disconnect } from '@/lib/allegro/auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    await disconnect();
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to disconnect' },
      { status: 500 }
    );
  }
}
