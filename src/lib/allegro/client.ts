import { getValidToken, refreshToken } from './auth';

const ALLEGRO_API_URL = 'https://api.allegro.pl';

export class AllegroClient {
  private token: string | null = null;

  async getToken(): Promise<string> {
    if (!this.token) {
      this.token = await getValidToken();
    }
    if (!this.token) {
      throw new Error('Not authenticated with Allegro');
    }
    return this.token;
  }

  async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = await this.getToken();

    const response = await fetch(`${ALLEGRO_API_URL}${path}`, {
      ...options,
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.allegro.public.v1+json',
        'Content-Type': 'application/vnd.allegro.public.v1+json',
        ...options.headers,
      },
    });

    if (response.status === 401) {
      // Token expired, try refresh
      this.token = await refreshToken();
      const retryResponse = await fetch(`${ALLEGRO_API_URL}${path}`, {
        ...options,
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'Accept': 'application/vnd.allegro.public.v1+json',
          'Content-Type': 'application/vnd.allegro.public.v1+json',
          ...options.headers,
        },
      });

      if (!retryResponse.ok) {
        throw new Error(`Allegro API error: ${retryResponse.status} ${await retryResponse.text()}`);
      }

      return retryResponse.json();
    }

    if (!response.ok) {
      throw new Error(`Allegro API error: ${response.status} ${await response.text()}`);
    }

    return response.json();
  }
}

// Singleton instance
let clientInstance: AllegroClient | null = null;

export function getAllegroClient(): AllegroClient {
  if (!clientInstance) {
    clientInstance = new AllegroClient();
  }
  return clientInstance;
}
