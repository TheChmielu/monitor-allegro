/**
 * Stawki prowizji Allegro według kategorii (ALLEGRO.PL)
 * Źródło: Załącznik nr 4 od 2026-03-02 (oficjalny cennik Allegro)
 *
 * Prowizja naliczana jest od ceny brutto (z VAT) towaru + koszt dostawy wybranej przez kupującego.
 * Podane stawki to wartości NETTO (przed doliczeniem VAT 23% na prowizję).
 * Minimalna prowizja: 0,40 zł netto za sztukę.
 */

export interface CommissionRule {
  type: 'flat' | 'flat_capped' | 'tiered';
  /** Główna stawka procentowa (netto, %) */
  rate: number;
  /** Maksymalna kwota prowizji netto (PLN) - dotyczy flat_capped */
  maxFee?: number;
  /** Próg cenowy brutto (PLN) dla reguły tiered */
  threshold?: number;
  /** Stawka poniżej progu (%) - dotyczy tiered */
  belowRate?: number;
  /** Stała część powyżej progu (PLN netto) - dotyczy tiered */
  aboveBase?: number;
  /** Stawka od nadwyżki powyżej progu (%) - dotyczy tiered */
  aboveRate?: number;
}

export interface CategoryFeeInfo {
  /** Stawka do wyświetlenia (%), dla tiered = stawka podstawowa/poniżej progu */
  commissionRate: number;
  /** Czytelny opis reguły */
  description: string;
  /** Szczegóły reguły do kalkulacji */
  rule: CommissionRule;
}

/**
 * Oblicz prowizję netto (PLN) na podstawie ceny brutto i reguły
 */
export function calculateCommissionFromRule(priceBrutto: number, rule: CommissionRule): number {
  const MIN_FEE = 0.40; // minimum 0,40 zł netto na sztukę

  let fee: number;

  if (rule.type === 'flat') {
    fee = (priceBrutto * rule.rate) / 100;
  } else if (rule.type === 'flat_capped') {
    fee = Math.min((priceBrutto * rule.rate) / 100, rule.maxFee ?? Infinity);
  } else {
    // tiered
    const threshold = rule.threshold ?? 0;
    if (priceBrutto <= threshold) {
      fee = (priceBrutto * (rule.belowRate ?? rule.rate)) / 100;
    } else {
      fee = (rule.aboveBase ?? 0) + ((priceBrutto - threshold) * (rule.aboveRate ?? rule.rate)) / 100;
    }
  }

  return Math.max(fee, MIN_FEE);
}

/**
 * Oblicz prowizję netto (PLN) dla danej ceny brutto i ścieżki kategorii
 */
export function calculateCommission(priceBrutto: number, categoryPath: string): number {
  const info = getCategoryFeeInfo(categoryPath);
  if (!info) return Math.max((priceBrutto * 9) / 100, 0.40);
  return calculateCommissionFromRule(priceBrutto, info.rule);
}

// ---------------------------------------------------------------------------
// Reguły dopasowania – KOLEJNOŚĆ MA ZNACZENIE: od najbardziej szczegółowej
// do ogólnej. Pierwsza pasująca reguła wygrywa.
// ---------------------------------------------------------------------------

interface MatchRule {
  /** Wszystkie te frazy muszą być w ścieżce kategorii (case-insensitive) */
  requires: string[];
  /** Przynajmniej jedna z tych fraz musi być w ścieżce (jeśli podana) */
  anyOf?: string[];
  /** Żadna z tych fraz nie może być w ścieżce */
  exclude?: string[];
  info: CategoryFeeInfo;
}

const RULES: MatchRule[] = [
  // =========================================================================
  // AKCESORIA (specyficzne kategorie z regułą tiered)
  // ≤90 zł: 13%, >90 zł: 11,70 zł + 8% nadwyżki
  // =========================================================================
  {
    requires: ['akcesoria'],
    exclude: ['elektronika', 'motoryzacja', 'sport i turystyka'],
    info: {
      commissionRate: 13,
      description: 'Akcesoria — do 90 zł: 13%, powyżej 90 zł: 11,70 zł + 8%',
      rule: { type: 'tiered', rate: 13, threshold: 90, belowRate: 13, aboveBase: 11.70, aboveRate: 8 },
    },
  },

  // =========================================================================
  // DOM I OGRÓD — od najbardziej szczegółowej do ogólnej
  // =========================================================================
  // 4,5%, max 250 zł: Myjki ciśnieniowe, Odkurzacze piorące/przemysłowe, Klimatyzatory, Wentylatory
  {
    requires: ['dom i ogród'],
    anyOf: ['myjki ciśnieniowe', 'odkurzacze piorące', 'odkurzacze przemysłowe', 'klimatyzatory', 'wentylatory'],
    info: {
      commissionRate: 4.5,
      description: 'Dom i ogród (myjki, klimatyzatory, odkurzacze przemysłowe) — 4,5%, max 250 zł',
      rule: { type: 'flat_capped', rate: 4.5, maxFee: 250 },
    },
  },
  // 5,5%, max 120 zł: Domki, Baseny, Grille, Kosiarki, Piły, Wertykulatory itp.
  {
    requires: ['dom i ogród'],
    anyOf: ['domki', 'baseny', 'jacuzzi', 'grille elektryczne', 'grille gazowe', 'grille węglowe', 'paleniska', 'glebogryzarki', 'kosiarki', 'kosy i podkaszarki', 'odśnieżarki', 'rozdrabniacze', 'wertykulatory'],
    info: {
      commissionRate: 5.5,
      description: 'Dom i ogród (maszyny ogrodowe, sprzęt AGD outdoor) — 5,5%, max 120 zł',
      rule: { type: 'flat_capped', rate: 5.5, maxFee: 120 },
    },
  },
  // 8%, max 250 zł: Inteligentny dom, Agregaty, Alarmy, Pompy, Ogrzewanie, Drzwi, Okna, Łazienka, itp.
  {
    requires: ['dom i ogród'],
    anyOf: ['inteligentny dom', 'agregaty prądotwórcze', 'przecinarki do glazury', 'alarmy', 'pompy i hydrofory', 'garaże', 'kominki i akcesoria', 'ogrzewanie', 'drzwi', 'okna i parapety', 'podłogi', 'schody', 'kuchnia', 'łazienka', 'narzędzia hydrauliczne', 'zabezpieczenia przeciwpożarowe'],
    info: {
      commissionRate: 8,
      description: 'Dom i ogród (budownictwo, ogrzewanie, smart home) — 8%, max 250 zł',
      rule: { type: 'flat_capped', rate: 8, maxFee: 250 },
    },
  },
  // 9%, max 140 zł: specyficzne narzędzia (Wkrętaki, Imadła, Pistolety, Przyrządy miernicze itp.)
  {
    requires: ['dom i ogród', 'narzędzia'],
    anyOf: ['wkrętaki', 'imadła', 'młotki', 'nożyce do blachy', 'organizacja i przechowywanie', 'osprzęt do elektronarzędzi', 'części do elektronarzędzi', 'pistolety do kleju', 'pistolety do pianki', 'pistolety do silikonu', 'pistolety malarskie', 'przyrządy miernicze', 'szczypce', 'ściski', 'wciągarki', 'zgrzewarki', 'zszywacze'],
    info: {
      commissionRate: 9,
      description: 'Dom i ogród (narzędzia ręczne i akcesoria) — 9%, max 140 zł',
      rule: { type: 'flat_capped', rate: 9, maxFee: 140 },
    },
  },
  // 10%, max 250 zł: Ogród, Budownictwo i Akcesoria, Doniczki
  {
    requires: ['dom i ogród'],
    anyOf: ['ogród', 'budownictwo i akcesoria', 'doniczki i osłonki'],
    exclude: ['myjki ciśnieniowe', 'klimatyzator', 'kosiarki', 'piły', 'alarmy', 'inteligentny dom'],
    info: {
      commissionRate: 10,
      description: 'Dom i ogród (ogród, budownictwo) — 10%, max 250 zł',
      rule: { type: 'flat_capped', rate: 10, maxFee: 250 },
    },
  },
  // Meble: 9%, max 250 zł
  {
    requires: ['meble'],
    exclude: ['kolekcje i sztuka'],
    info: {
      commissionRate: 9,
      description: 'Meble, meble biurowe, regały, meble ogrodowe — 9%, max 250 zł',
      rule: { type: 'flat_capped', rate: 9, maxFee: 250 },
    },
  },
  // Dom i ogród (ogólna) — 11%
  {
    requires: ['dom i ogród'],
    info: {
      commissionRate: 11,
      description: 'Dom i ogród (ogólna) — 11%',
      rule: { type: 'flat', rate: 11 },
    },
  },

  // =========================================================================
  // DZIECKO
  // =========================================================================
  // 5%: LEGO, Nianie elektroniczne, Żywność dla dzieci
  {
    requires: ['dziecko'],
    anyOf: ['lego', 'nianie elektroniczne', 'monitory oddechu', 'żywność dla dzieci'],
    info: {
      commissionRate: 5,
      description: 'Dziecko (LEGO, nianie, żywność) — 5%',
      rule: { type: 'flat', rate: 5 },
    },
  },
  // 8%: Wózki, Foteliki samochodowe, Klocki (bez LEGO)
  {
    requires: ['dziecko'],
    anyOf: ['wózki', 'foteliki samochodowe', 'klocki'],
    exclude: ['lego'],
    info: {
      commissionRate: 8,
      description: 'Dziecko (wózki, foteliki, klocki) — 8%',
      rule: { type: 'flat', rate: 8 },
    },
  },
  // 9%: Zdrowie i higiena, Zabawki ogrodowe, Lalki i akcesoria
  {
    requires: ['dziecko'],
    anyOf: ['zdrowie i higiena', 'zabawki ogrodowe', 'lalki i akcesoria'],
    info: {
      commissionRate: 9,
      description: 'Dziecko (zdrowie, zabawki ogrodowe, lalki) — 9%',
      rule: { type: 'flat', rate: 9 },
    },
  },
  // 11,5%: ogólna
  {
    requires: ['dziecko'],
    info: {
      commissionRate: 11.5,
      description: 'Dziecko (ogólna) — 11,5%',
      rule: { type: 'flat', rate: 11.5 },
    },
  },

  // =========================================================================
  // ELEKTRONIKA
  // =========================================================================
  // 2,5%: Laptopy, Komputery stacjonarne, Telewizory, Konsole, Podzespoły, Dyski, Monitory, Pre-paid
  {
    requires: ['elektronika'],
    anyOf: ['laptopy', 'komputery stacjonarne', 'telewizory', 'konsole', 'podzespoły komputerowe', 'dyski i pamięci przenośne', 'monitory komputerowe', 'pre-paid', 'nawilżacze', 'stacje parowe', 'ekspresy ciśnieniowe', 'depilatory', 'roboty kuchenne', 'projektory', 'pamięć ram', 'serwery i akcesoria', 'playstation vr'],
    info: {
      commissionRate: 2.5,
      description: 'Elektronika (laptopy, TV, konsole, podzespoły, AGD premium) — 2,5%',
      rule: { type: 'flat', rate: 2.5 },
    },
  },
  // 6%: Zasilacze i Obudowy TYLKO w ramach Podzespoły komputerowe
  {
    requires: ['elektronika', 'podzespoły komputerowe'],
    anyOf: ['zasilacze', 'obudowy'],
    info: {
      commissionRate: 6,
      description: 'Elektronika – Podzespoły komputerowe (zasilacze, obudowy) — 6%',
      rule: { type: 'flat', rate: 6 },
    },
  },
  // 6%: Głośniki, Słuchawki, Sprzęt audio, TV i Video (bez akcesoriów), Listwy zasilające
  {
    requires: ['elektronika'],
    anyOf: ['głośniki', 'słuchawki', 'sprzęt audio', 'tv i video', 'nagrywarki i napędy', 'napędy dyskietek', 'listwy zasilające i ups', 'mikrofony'],
    info: {
      commissionRate: 6,
      description: 'Elektronika (audio, TV i Video) — 6%',
      rule: { type: 'flat', rate: 6 },
    },
  },
  // 8%: Tusze, Tonery, Oprogramowanie, Sprzęt estradowy, Termowentylatory, Grzejniki, Gadżety
  {
    requires: ['elektronika'],
    anyOf: ['tusze', 'tonery', 'taśmy barwiące', 'oprogramowanie', 'stare komputery', 'sprzęt estradowy', 'termowentylatory', 'grzejniki elektryczne', 'gadżety elektroniczne'],
    info: {
      commissionRate: 8,
      description: 'Elektronika (tonery, oprogramowanie, gadżety) — 8%',
      rule: { type: 'flat', rate: 8 },
    },
  },
  // Elektronika akcesoria (tiered): ≤60 zł: 15%, >60 zł: 9 zł + 8%
  // (karty pamięci, powerbanki, akcesoria GSM, etui, folie, paski, ładowarki,
  //  Zasilanie w RTV i AGD, Piloty itp.)
  {
    requires: ['elektronika'],
    anyOf: ['karty pamięci', 'powerbanki', 'akcesoria gsm', 'akcesoria do telewizorów', 'etui', 'folie i szkła ochronne', 'paski i bransolety', 'ładowarki i stacje dokujące', 'akumulatory do odkurzaczy', 'filtry do odkurzaczy', 'worki do odkurzaczy', 'ssawki i szczotki', 'kable, przewody', 'wtyki, gniazda', 'zasilanie', 'piloty', 'obudowy i kieszenie'],
    info: {
      commissionRate: 15,
      description: 'Elektronika Akcesoria — do 60 zł: 15%, powyżej 60 zł: 9 zł + 8%',
      rule: { type: 'tiered', rate: 15, threshold: 60, belowRate: 15, aboveBase: 9, aboveRate: 8 },
    },
  },
  // 4,5%: Elektronika ogólna (RTV, AGD, aparaty, drony itp.)
  {
    requires: ['elektronika'],
    info: {
      commissionRate: 4.5,
      description: 'Elektronika (ogólna) — 4,5%',
      rule: { type: 'flat', rate: 4.5 },
    },
  },

  // =========================================================================
  // FIRMA I USŁUGI
  // =========================================================================
  // 4,5%, max 250 zł: Profesjonalne urządzenia czyszczące, Kuchnie gastronomiczne, Maszyny zmywające
  {
    requires: ['firma i usługi'],
    anyOf: ['profesjonalne urządzenia czyszczące', 'kuchnie', 'maszyny zmywające'],
    info: {
      commissionRate: 4.5,
      description: 'Firma i usługi (prof. urządzenia czyszczące, kuchnie gastronomiczne) — 4,5%, max 250 zł',
      rule: { type: 'flat_capped', rate: 4.5, maxFee: 250 },
    },
  },
  // 7,5%, max 250 zł: Przemysł energetyczny, Poligrafia, Maszyny i urządzenia, Gastronomia, Budownictwo przemysłowe
  {
    requires: ['firma i usługi'],
    anyOf: ['przemysł energetyczny', 'poligrafia', 'maszyny i urządzenia', 'gastronomia', 'budownictwo przemysłowe'],
    info: {
      commissionRate: 7.5,
      description: 'Firma i usługi (przemysł, maszyny, gastronomia) — 7,5%, max 250 zł',
      rule: { type: 'flat_capped', rate: 7.5, maxFee: 250 },
    },
  },
  // 10,5%, max 500 zł: ogólna
  {
    requires: ['firma i usługi'],
    info: {
      commissionRate: 10.5,
      description: 'Firma i usługi (ogólna) — 10,5%, max 500 zł',
      rule: { type: 'flat_capped', rate: 10.5, maxFee: 500 },
    },
  },

  // =========================================================================
  // KOLEKCJE I SZTUKA
  // =========================================================================
  // 3%, max 30 zł: Złote monety kolekcjonerskie, Produkty inwestycyjne
  {
    requires: ['kolekcje i sztuka'],
    anyOf: ['złote monety', 'produkty inwestycyjne'],
    info: {
      commissionRate: 3,
      description: 'Kolekcje i sztuka (monety, produkty inwestycyjne) — 3%, max 30 zł',
      rule: { type: 'flat_capped', rate: 3, maxFee: 30 },
    },
  },
  // 14%: Rękodzieło (bez "Przedmioty ręcznie wykonane")
  {
    requires: ['kolekcje i sztuka', 'rękodzieło'],
    exclude: ['przedmioty ręcznie wykonane'],
    info: {
      commissionRate: 14,
      description: 'Kolekcje i sztuka (Rękodzieło) — 14%',
      rule: { type: 'flat', rate: 14 },
    },
  },
  // 11%, max 210 zł: ogólna
  {
    requires: ['kolekcje i sztuka'],
    info: {
      commissionRate: 11,
      description: 'Kolekcje i sztuka (ogólna) — 11%, max 210 zł',
      rule: { type: 'flat_capped', rate: 11, maxFee: 210 },
    },
  },

  // =========================================================================
  // KULTURA I ROZRYWKA
  // =========================================================================
  // 5%: Podręczniki szkolne, Audiobooki, Ebooki, Gry (w Kody i doładowania)
  {
    requires: ['kultura i rozrywka'],
    anyOf: ['podręczniki szkolne', 'audiobooki', 'ebooki'],
    info: {
      commissionRate: 5,
      description: 'Kultura i rozrywka (podręczniki, audiobooki, ebooki) — 5%',
      rule: { type: 'flat', rate: 5 },
    },
  },
  // 7,5%, max 100 zł: Gry (bez planszowych), Kody i doładowania, Instrumenty
  {
    requires: ['kultura i rozrywka'],
    anyOf: ['gry', 'kody i doładowania', 'instrumenty'],
    info: {
      commissionRate: 7.5,
      description: 'Kultura i rozrywka (gry, kody, instrumenty) — 7,5%, max 100 zł',
      rule: { type: 'flat_capped', rate: 7.5, maxFee: 100 },
    },
  },
  // 8,5%: ogólna
  {
    requires: ['kultura i rozrywka'],
    info: {
      commissionRate: 8.5,
      description: 'Kultura i rozrywka (ogólna) — 8,5%',
      rule: { type: 'flat', rate: 8.5 },
    },
  },

  // =========================================================================
  // MODA — tiered jak Odzież/Obuwie
  // ≤110 zł: 11,5%, >110 zł: 12,65 zł + 7,5%
  // =========================================================================
  {
    requires: ['moda'],
    info: {
      commissionRate: 11.5,
      description: 'Moda — do 110 zł: 11,5%, powyżej 110 zł: 12,65 zł + 7,5%',
      rule: { type: 'tiered', rate: 11.5, threshold: 110, belowRate: 11.5, aboveBase: 12.65, aboveRate: 7.5 },
    },
  },

  // =========================================================================
  // ODZIEŻ / OBUWIE (poza Motoryzacja)
  // ≤110 zł: 11,5%, >110 zł: 12,65 zł + 7,5%
  // =========================================================================
  {
    requires: ['odzież'],
    exclude: ['motoryzacja'],
    info: {
      commissionRate: 11.5,
      description: 'Odzież — do 110 zł: 11,5%, powyżej 110 zł: 12,65 zł + 7,5%',
      rule: { type: 'tiered', rate: 11.5, threshold: 110, belowRate: 11.5, aboveBase: 12.65, aboveRate: 7.5 },
    },
  },
  {
    requires: ['obuwie'],
    exclude: ['motoryzacja'],
    info: {
      commissionRate: 11.5,
      description: 'Obuwie — do 110 zł: 11,5%, powyżej 110 zł: 12,65 zł + 7,5%',
      rule: { type: 'tiered', rate: 11.5, threshold: 110, belowRate: 11.5, aboveBase: 12.65, aboveRate: 7.5 },
    },
  },

  // =========================================================================
  // MOTORYZACJA
  // =========================================================================
  // 4,5%, max 120 zł: Paliwa, Opony i felgi (bez osprzętu)
  {
    requires: ['motoryzacja'],
    anyOf: ['paliwa', 'opony i felgi'],
    info: {
      commissionRate: 4.5,
      description: 'Motoryzacja (paliwa, opony, felgi) — 4,5%, max 120 zł',
      rule: { type: 'flat_capped', rate: 4.5, maxFee: 120 },
    },
  },
  // 6%, max 120 zł: Odkurzacze, Szlifierki, Wiertarki i wkrętarki, Oleje silnikowe
  {
    requires: ['motoryzacja'],
    anyOf: ['odkurzacze', 'szlifierki', 'wiertarki', 'oleje silnikowe'],
    info: {
      commissionRate: 6,
      description: 'Motoryzacja (odkurzacze, szlifierki, wiertarki, oleje) — 6%, max 120 zł',
      rule: { type: 'flat_capped', rate: 6, maxFee: 120 },
    },
  },
  // 9%, max 140 zł: ogólna Motoryzacja (nowe) / 16% (używane)
  // Uproszczenie: zakładamy "Nowy" → 9%
  {
    requires: ['motoryzacja'],
    info: {
      commissionRate: 9,
      description: 'Motoryzacja (nowe: 9%, używane: 16%) — max 140 zł',
      rule: { type: 'flat_capped', rate: 9, maxFee: 140 },
    },
  },

  // =========================================================================
  // SPORT I TURYSTYKA
  // =========================================================================
  // 8%, max 120 zł: Hulajnogi elektryczne, Rowery (poza Dziecięcymi), Deskorolki, Trenażery
  {
    requires: ['sport i turystyka'],
    anyOf: ['hulajnogi elektryczne', 'inne pojazdy elektryczne', 'deskorolki elektryczne', 'trenażery', 'rowery'],
    exclude: ['dziecięce', 'części'],
    info: {
      commissionRate: 8,
      description: 'Sport i turystyka (hulajnogi, rowery, trenażery) — 8%, max 120 zł',
      rule: { type: 'flat_capped', rate: 8, maxFee: 120 },
    },
  },
  // 8,5%, max 140 zł: Sprzęt elektroniczny, Optyka, Suplementy, Sporty zimowe
  {
    requires: ['sport i turystyka'],
    anyOf: ['sprzęt elektroniczny', 'optyka', 'suplementy', 'odżywki', 'sporty zimowe'],
    info: {
      commissionRate: 8.5,
      description: 'Sport i turystyka (elektronika, optyka, suplementy, sporty zimowe) — 8,5%, max 140 zł',
      rule: { type: 'flat_capped', rate: 8.5, maxFee: 140 },
    },
  },
  // 10,5%, max 120 zł: Części rowerowe, Siłownia i fitness, Pontony, Lodówki turystyczne
  {
    requires: ['sport i turystyka'],
    anyOf: ['części', 'rowery i akcesoria', 'siłownia', 'fitness', 'pontony', 'lodówki turystyczne'],
    info: {
      commissionRate: 10.5,
      description: 'Sport i turystyka (części rowerowe, fitness, pontony) — 10,5%, max 120 zł',
      rule: { type: 'flat_capped', rate: 10.5, maxFee: 120 },
    },
  },
  // 11,5%: ogólna
  {
    requires: ['sport i turystyka'],
    info: {
      commissionRate: 11.5,
      description: 'Sport i turystyka (ogólna) — 11,5%',
      rule: { type: 'flat', rate: 11.5 },
    },
  },

  // =========================================================================
  // SUPERMARKET
  // =========================================================================
  // 5%: Herbata, Kawa, Napoje, Słodycze, Alkohol Free, Yerba, Mięso, Nabiał, Pieczywo, Ryby, Warzywa
  {
    requires: ['supermarket'],
    anyOf: ['herbata', 'kawa', 'napoje', 'słodycze', 'alkohol free', 'yerba', 'mięso', 'nabiał', 'pieczywo', 'ryby', 'warzywa i owoce'],
    info: {
      commissionRate: 5,
      description: 'Supermarket (żywność) — 5%',
      rule: { type: 'flat', rate: 5 },
    },
  },
  // 6%: Karma i smakołyki dla psów i kotów
  {
    requires: ['supermarket'],
    anyOf: ['karmy', 'smakołyki'],
    info: {
      commissionRate: 6,
      description: 'Supermarket (karma dla zwierząt) — 6%',
      rule: { type: 'flat', rate: 6 },
    },
  },
  // 10,5%: ogólna
  {
    requires: ['supermarket'],
    info: {
      commissionRate: 10.5,
      description: 'Supermarket (ogólna) — 10,5%',
      rule: { type: 'flat', rate: 10.5 },
    },
  },

  // =========================================================================
  // URODA
  // =========================================================================
  // 8%: Urządzenia, Perfumy i wody, Pielęgnacja
  {
    requires: ['uroda'],
    anyOf: ['urządzenia', 'perfumy i wody', 'pielęgnacja'],
    info: {
      commissionRate: 8,
      description: 'Uroda (urządzenia, perfumy, pielęgnacja) — 8%',
      rule: { type: 'flat', rate: 8 },
    },
  },
  // 10%: ogólna
  {
    requires: ['uroda'],
    info: {
      commissionRate: 10,
      description: 'Uroda (ogólna) — 10%',
      rule: { type: 'flat', rate: 10 },
    },
  },

  // =========================================================================
  // ZDROWIE
  // =========================================================================
  // 1%: Leki bez recepty
  {
    requires: ['zdrowie', 'leki bez recepty'],
    info: {
      commissionRate: 1,
      description: 'Zdrowie (leki bez recepty) — 1%',
      rule: { type: 'flat', rate: 1 },
    },
  },
  // 6%: Dermokosmetyki, Irygatory, Szczoteczki
  {
    requires: ['zdrowie'],
    anyOf: ['dermokosmetyki', 'irygatory', 'szczoteczki'],
    info: {
      commissionRate: 6,
      description: 'Zdrowie (dermokosmetyki, irygatory, szczoteczki) — 6%',
      rule: { type: 'flat', rate: 6 },
    },
  },
  // 13%: Erotyka (bez bielizny/obuwia)
  {
    requires: ['zdrowie', 'erotyka'],
    exclude: ['bielizna i odzież erotyczna', 'obuwie erotyczne'],
    info: {
      commissionRate: 13,
      description: 'Zdrowie (erotyka) — 13%',
      rule: { type: 'flat', rate: 13 },
    },
  },
  // 10,5%: ogólna
  {
    requires: ['zdrowie'],
    info: {
      commissionRate: 10.5,
      description: 'Zdrowie (ogólna) — 10,5%',
      rule: { type: 'flat', rate: 10.5 },
    },
  },

  // =========================================================================
  // WSZYSTKIE KATEGORIE "POZOSTAŁE" — 17%
  // =========================================================================
  {
    requires: ['pozostałe'],
    info: {
      commissionRate: 17,
      description: 'Pozostałe — 17%',
      rule: { type: 'flat', rate: 17 },
    },
  },
];

/**
 * Pobierz informację o prowizji dla pełnej ścieżki kategorii.
 * Ścieżka ma format: "Allegro > Kategoria1 > Kategoria2 > ..."
 */
export function getCategoryFeeInfo(categoryPath: string): CategoryFeeInfo | null {
  if (!categoryPath) return null;
  const lowerPath = categoryPath.toLowerCase();

  for (const rule of RULES) {
    // All requires must be present
    if (!rule.requires.every(r => lowerPath.includes(r.toLowerCase()))) continue;

    // At least one anyOf must be present (if specified)
    if (rule.anyOf && !rule.anyOf.some(a => lowerPath.includes(a.toLowerCase()))) continue;

    // None of excludes must be present
    if (rule.exclude && rule.exclude.some(e => lowerPath.includes(e.toLowerCase()))) continue;

    return rule.info;
  }

  // Domyślna prowizja gdy kategoria nieznana
  return {
    commissionRate: 9,
    description: 'Prowizja standardowa ~9% (kategoria nierozpoznana)',
    rule: { type: 'flat', rate: 9 },
  };
}

/**
 * Formatuj opis reguły prowizji do wyświetlenia
 */
export function formatCommissionRule(rule: CommissionRule): string {
  if (rule.type === 'flat') {
    return `${rule.rate}%`;
  }
  if (rule.type === 'flat_capped') {
    return `${rule.rate}%, max ${rule.maxFee} zł`;
  }
  if (rule.type === 'tiered') {
    return `do ${rule.threshold} zł: ${rule.belowRate}%, powyżej: ${rule.aboveBase} zł + ${rule.aboveRate}%`;
  }
  return `${rule.rate}%`;
}

/**
 * Oblicz szacowaną oszczędność przy zmianie kategorii
 */
export function calculatePotentialSavings(
  revenue: number,
  currentCategoryPath: string,
  targetCommissionRate: number = 5
): { currentFee: number; targetFee: number; savings: number; savingsPercent: number } {
  const currentInfo = getCategoryFeeInfo(currentCategoryPath);
  const currentRate = currentInfo?.commissionRate ?? 9;

  const currentFee = (revenue * currentRate) / 100;
  const targetFee = (revenue * targetCommissionRate) / 100;
  const savings = currentFee - targetFee;
  const savingsPercent = currentFee > 0 ? (savings / currentFee) * 100 : 0;

  return { currentFee, targetFee, savings, savingsPercent };
}

/**
 * Pobierz sugestie alternatywnych kategorii z niższą prowizją
 */
export function getSuggestedCategories(categoryPath: string): Array<{ path: string; rate: number }> {
  const currentFee = getCategoryFeeInfo(categoryPath);
  if (!currentFee || currentFee.commissionRate <= 6) return [];

  const suggestions: Array<{ path: string; rate: number }> = [];

  if (categoryPath.toLowerCase().includes('oświetlenie') || categoryPath.toLowerCase().includes('led') || categoryPath.toLowerCase().includes('żarówk')) {
    suggestions.push({ path: 'Dom i ogród > Oświetlenie > Żarówki LED', rate: 11 });
  }

  if (categoryPath.toLowerCase().includes('elektronika')) {
    suggestions.push({ path: 'Elektronika (ogólna)', rate: 4.5 });
  }

  if (categoryPath.toLowerCase().includes('przemysł') || currentFee.commissionRate > 12) {
    suggestions.push({ path: 'Firma i usługi > Przemysł > Maszyny i urządzenia', rate: 7.5 });
  }

  return suggestions;
}

/**
 * Pobierz sugestię optymalizacji kategorii
 */
export function getCategoryOptimizationSuggestion(categoryPath: string): string | null {
  const currentFee = getCategoryFeeInfo(categoryPath);
  const suggestions = getSuggestedCategories(categoryPath);

  if (suggestions.length > 0) {
    const lines = [
      'Rozważ przeniesienie do kategorii z niższą prowizją:',
      ...suggestions.map(s => `• ${s.path} (~${s.rate}%)`),
      '',
      'Upewnij się, że produkt faktycznie pasuje do nowej kategorii!',
      'Nieprawidłowa kategoryzacja może skutkować usunięciem oferty przez Allegro.',
    ];
    return lines.join('\n');
  }

  if (currentFee && currentFee.commissionRate <= 6) {
    return 'Ta kategoria ma jedną z niższych prowizji na Allegro.';
  }

  return null;
}
