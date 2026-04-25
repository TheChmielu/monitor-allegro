import { NextRequest, NextResponse } from 'next/server';
import { exchangeCode } from '@/lib/allegro/auth';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const error = request.nextUrl.searchParams.get('error');

  const redirectUri = process.env.ALLEGRO_REDIRECT_URI || request.url;
  const baseUrl = redirectUri.replace(/\/auth\/callback.*$/, '');

  if (error) {
    return NextResponse.redirect(new URL(`/settings?error=${error}`, baseUrl));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/settings?error=no_code', baseUrl));
  }

  try {
    await exchangeCode(code);
    return NextResponse.redirect(new URL('/settings?connected=true', baseUrl));
  } catch (err) {
    console.error('OAuth callback error:', err);
    return NextResponse.redirect(
      new URL(`/settings?error=token_exchange_failed`, baseUrl)
    );
  }
}
