export interface AllegroTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface AllegroOffer {
  id: string;
  name: string;
  sellingMode: {
    price: { amount: string; currency: string };
    format: string;
  };
  stock: { available: number; sold: number };
  status: string;
  stats?: {
    watchersCount: number;
    visitsCount: number;
  };
  category?: { id: string };
  primaryImage?: { url: string };
  external?: { id: string };
  delivery?: {
    handlingTime?: string; // PT24H, PT48H
    shipmentDate?: string;
    shippingRates?: {
      id: string;
      name: string;
      price?: { amount: string; currency: string };
    }[];
  };
}

export interface AllegroOffersResponse {
  offers: AllegroOffer[];
  count: number;
  totalCount: number;
}

export interface AllegroBillingEntry {
  id: string;
  offer?: { id: string; name: string };
  order?: { id: string };
  type: { id: string; name: string };
  value: { amount: string; currency: string };
  balance?: { amount: string; currency: string };
  occurredAt: string;
}

export interface AllegroBillingResponse {
  billingEntries: AllegroBillingEntry[];
}

export interface AllegroCheckoutForm {
  id: string;
  buyer: { login: string };
  payment: {
    type: string;
    paidAmount: { amount: string; currency: string };
  };
  status: string;
  lineItems: Array<{
    id: string;
    offer: { id: string; name: string };
    quantity: number;
    price: { amount: string; currency: string };
  }>;
  updatedAt: string;
}

export interface AllegroOrdersResponse {
  checkoutForms: AllegroCheckoutForm[];
  count: number;
  totalCount: number;
}
