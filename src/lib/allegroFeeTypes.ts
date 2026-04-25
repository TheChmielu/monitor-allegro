/**
 * Mapowanie kodów opłat Allegro na czytelne nazwy po polsku
 * Źródło: Dokumentacja Allegro API - billing entries
 */

export interface FeeTypeInfo {
  name: string;
  description: string;
  category: 'COMMISSION' | 'DELIVERY' | 'ADS' | 'PROMO' | 'OTHER';
}

export const ALLEGRO_FEE_TYPES: Record<string, FeeTypeInfo> = {
  // PROWIZJE (Commission)
  SUC: {
    name: 'Prowizja od sprzedaży',
    description: 'Success fee - prowizja Allegro od wartości sprzedaży',
    category: 'COMMISSION',
  },

  // DOSTAWA (Delivery)
  HLB: {
    name: 'Dostawa Allegro Smart!',
    description: 'Opłata za dostawę w ramach programu Allegro Smart!',
    category: 'DELIVERY',
  },
  HB4: {
    name: 'Dostawa InPost Paczkomaty',
    description: 'Opłata za dostawę do Paczkomatu InPost',
    category: 'DELIVERY',
  },
  DXP: {
    name: 'Dostawa ekspresowa',
    description: 'Opłata za dostawę ekspresową',
    category: 'DELIVERY',
  },
  DPB: {
    name: 'Dostawa Paczka w Ruchu',
    description: 'Opłata za dostawę Paczka w Ruchu',
    category: 'DELIVERY',
  },
  ORB: {
    name: 'Dostawa Orlen Paczka',
    description: 'Opłata za dostawę do punktu Orlen Paczka',
    category: 'DELIVERY',
  },
  HXO: {
    name: 'Dostawa InPost Kurier',
    description: 'Opłata za dostawę kurierem InPost',
    category: 'DELIVERY',
  },
  HB1: {
    name: 'Dostawa do Paczkomatu 24/7',
    description: 'Opłata za dostawę do Paczkomatu całodobowego',
    category: 'DELIVERY',
  },
  DDP: {
    name: 'Dostawa DPD',
    description: 'Opłata za dostawę kurierem DPD',
    category: 'DELIVERY',
  },
  DTR: {
    name: 'Dostawa Allegro Kurier 48h',
    description: 'Opłata za dostawę Allegro Kurier w 48h',
    category: 'DELIVERY',
  },
  DPA: {
    name: 'Dostawa Paczka w Ruchu 24h',
    description: 'Opłata za dostawę Paczka w Ruchu ekspresowa',
    category: 'DELIVERY',
  },
  DHR: {
    name: 'Dostawa pocztą',
    description: 'Opłata za dostawę Pocztą Polską',
    category: 'DELIVERY',
  },
  DPS: {
    name: 'Dostawa Paczka w Żabce',
    description: 'Opłata za dostawę do punktu w Żabce',
    category: 'DELIVERY',
  },
  HB3: {
    name: 'Dostawa InPost Mini',
    description: 'Opłata za dostawę do Paczkomatu Mini',
    category: 'DELIVERY',
  },
  HLA: {
    name: 'Dostawa Allegro One Kurier',
    description: 'Opłata za dostawę kurierem Allegro One',
    category: 'DELIVERY',
  },
  ITR: {
    name: 'Dostawa międzynarodowa',
    description: 'Opłata za dostawę zagraniczną',
    category: 'DELIVERY',
  },

  // REKLAMY (Ads)
  NSP: {
    name: 'Allegro Ads',
    description: 'Opłaty za kampanie reklamowe Allegro Ads (promowanie ofert)',
    category: 'ADS',
  },

  // PROMOWANIE / WYRÓŻNIENIA (Promotions)
  FSF: {
    name: 'Wyróżnienie oferty',
    description: 'Opłata za wyróżnienie oferty na listingu',
    category: 'PROMO',
  },
  RET: {
    name: 'Remarketing',
    description: 'Opłata za remarketing (ponowne dotarcie do użytkowników)',
    category: 'PROMO',
  },
  SB1: {
    name: 'Super oferta',
    description: 'Opłata za promocję "Super oferta"',
    category: 'PROMO',
  },

  // ZWROTY I KOREKTY
  REF: {
    name: 'Zwrot prowizji',
    description: 'Zwrot prowizji po anulowaniu zamówienia lub zwrocie towaru',
    category: 'OTHER',
  },

  // INNE
  SUB: {
    name: 'Subskrypcja',
    description: 'Opłata abonamentowa za konto firmowe',
    category: 'OTHER',
  },
};

/**
 * Pobierz czytelną nazwę opłaty
 */
export function getFeeTypeName(code: string): string {
  return ALLEGRO_FEE_TYPES[code]?.name ?? code;
}

/**
 * Pobierz opis opłaty
 */
export function getFeeTypeDescription(code: string): string {
  return ALLEGRO_FEE_TYPES[code]?.description ?? 'Nieznany typ opłaty';
}

/**
 * Pobierz kategorię opłaty
 */
export function getFeeTypeCategory(code: string): string {
  const category = ALLEGRO_FEE_TYPES[code]?.category ?? 'OTHER';
  const categoryNames = {
    COMMISSION: 'Prowizje',
    DELIVERY: 'Dostawa',
    ADS: 'Reklamy',
    PROMO: 'Promowanie',
    OTHER: 'Inne',
  };
  return categoryNames[category];
}
