const getDomain = () => process.env.FAKTUROWNIA_DOMAIN;
const getToken = () => process.env.FAKTUROWNIA_API_TOKEN;

function getBaseUrl() {
  const domain = getDomain();
  if (!domain) throw new Error('FAKTUROWNIA_DOMAIN not set');
  return `https://${domain}.fakturownia.pl`;
}

export interface FakturowniaProduct {
  id: number;
  name: string;
  code: string | null;
  ean_code: string | null;
  price_net: string;
  price_gross: string;
  purchase_price_net: string | null;
  purchase_price_gross: string | null;
  tax: string; // stawka VAT, np. "23"
  quantity_unit: string;
  warehouse_quantity: string;
}

export async function fetchProducts(page = 1, perPage = 100): Promise<FakturowniaProduct[]> {
  const token = getToken();
  if (!token) throw new Error('FAKTUROWNIA_API_TOKEN not set');

  const res = await fetch(
    `${getBaseUrl()}/products.json?page=${page}&per_page=${perPage}&api_token=${token}`
  );

  if (!res.ok) {
    throw new Error(`Fakturownia API error: ${res.status}`);
  }

  return res.json();
}

export async function fetchAllProducts(): Promise<FakturowniaProduct[]> {
  const all: FakturowniaProduct[] = [];
  let page = 1;

  while (true) {
    const batch = await fetchProducts(page, 100);
    if (!batch || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < 100) break;
    page++;
  }

  return all;
}

export function isConfigured(): boolean {
  return Boolean(getDomain() && getToken());
}
