import { prisma } from '@/lib/db';
import type { AllegroTokenResponse } from './types';

const ALLEGRO_AUTH_URL = 'https://allegro.pl/auth/oauth/authorize';
const ALLEGRO_TOKEN_URL = 'https://allegro.pl/auth/oauth/token';

function getCredentials() {
  const clientId = process.env.ALLEGRO_CLIENT_ID;
  const clientSecret = process.env.ALLEGRO_CLIENT_SECRET;
  const redirectUri = process.env.ALLEGRO_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error('Missing Allegro OAuth credentials in environment variables');
  }

  return { clientId, clientSecret, redirectUri };
}

function getBasicAuth() {
  const { clientId, clientSecret } = getCredentials();
  return Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
}

export function getAuthUrl(): string {
  const { clientId, redirectUri } = getCredentials();
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: [
      'allegro:api:sale:offers:read',
      'allegro:api:sale:offers:write',
      'allegro:api:orders:read',
      'allegro:api:billing:read',
    ].join(' '),
  });
  return `${ALLEGRO_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCode(code: string): Promise<void> {
  const { redirectUri } = getCredentials();

  const response = await fetch(ALLEGRO_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${getBasicAuth()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Token exchange failed: ${error}`);
  }

  const data: AllegroTokenResponse = await response.json();
  await saveToken(data);
}

export async function refreshToken(): Promise<string> {
  const token = await prisma.allegroToken.findFirst({
    orderBy: { createdAt: 'desc' },
  });

  if (!token) {
    throw new Error('No Allegro token found. Please connect your account.');
  }

  const response = await fetch(ALLEGRO_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${getBasicAuth()}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: token.refreshToken,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Token refresh failed: ${error}`);
  }

  const data: AllegroTokenResponse = await response.json();
  await saveToken(data);
  return data.access_token;
}

async function saveToken(data: AllegroTokenResponse): Promise<void> {
  const expiresAt = new Date(Date.now() + data.expires_in * 1000);

  // Delete old tokens and save new one
  await prisma.allegroToken.deleteMany();
  await prisma.allegroToken.create({
    data: {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt,
    },
  });
}

export async function getValidToken(): Promise<string | null> {
  const token = await prisma.allegroToken.findFirst({
    orderBy: { createdAt: 'desc' },
  });

  if (!token) return null;

  // Refresh if expires within 5 minutes
  if (token.expiresAt.getTime() - Date.now() < 5 * 60 * 1000) {
    return await refreshToken();
  }

  return token.accessToken;
}

export async function isConnected(): Promise<boolean> {
  const token = await prisma.allegroToken.findFirst({
    orderBy: { createdAt: 'desc' },
  });
  return token !== null;
}

export async function disconnect(): Promise<void> {
  await prisma.allegroToken.deleteMany();
}
