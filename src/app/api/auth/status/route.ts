import { NextResponse } from 'next/server';
import { isConnected } from '@/lib/allegro/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const connected = await isConnected();
    return NextResponse.json({ connected });
  } catch {
    return NextResponse.json({ connected: false });
  }
}
