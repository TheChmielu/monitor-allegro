import { ProblemType as ProblemTypeImport } from './problemAnalysis';

export type ProblemType = ProblemTypeImport;

export interface ProblemSuggestion {
  icon: string;
  action: string;
  details: string;
}

export function getProblemSuggestion(type: ProblemType): ProblemSuggestion {
  const suggestions: Record<ProblemType, ProblemSuggestion> = {
    NEGATIVE_MARGIN: {
      icon: '🚨',
      action: 'PILNE: Zwiększ cenę lub wycofaj ofertę',
      details: 'Ta oferta przynosi straty. Podnieś cenę sprzedaży, negocjuj niższą cenę zakupu lub rozważ wycofanie produktu z oferty.',
    },
    LOW_MARGIN: {
      icon: '⚠️',
      action: 'Optymalizuj rentowność',
      details: 'Marża poniżej 20% jest niska. Rozważ podniesienie ceny, negocjację lepszej ceny zakupu lub ograniczenie kosztów promowania.',
    },
    HIGH_FEES: {
      icon: '💸',
      action: 'Zoptymalizuj koszty dostawy i prowizji',
      details: 'Opłaty Allegro przekraczają 30% przychodu. Sprawdź możliwość zmiany formy dostawy (np. SMART), zmniejszenia prowizji (zmiana kategorii) lub podniesienia ceny.',
    },
    HIGH_ADS_COST: {
      icon: '📊',
      action: 'Przeanalizuj skuteczność kampanii reklamowych',
      details: 'Koszty reklam przekraczają 15% przychodu. Sprawdź współczynnik konwersji, zoptymalizuj stawki lub rozważ ograniczenie budżetu reklamowego. Jeśli brak sprzedaży - natychmiast wyłącz promowanie.',
    },
    NO_SALES: {
      icon: '🛑',
      action: 'Zwiększ widoczność i konkurencyjność',
      details: 'Brak sprzedaży w tym okresie. Sprawdź: (1) Czy cena jest konkurencyjna, (2) Czy tytuł i opis są zoptymalizowane, (3) Czy zdjęcia są wysokiej jakości, (4) Rozważ promowanie oferty.',
    },
    LOW_STOCK: {
      icon: '📦',
      action: 'Uzupełnij stan magazynowy',
      details: 'Stan magazynowy poniżej 5 sztuk. Zamów więcej produktów u dostawcy, aby uniknąć utraty pozycji w wyszukiwarce i rozczarowania klientów.',
    },
    NO_PURCHASE_PRICE: {
      icon: '📝',
      action: 'Uzupełnij cenę zakupu w Fakturowni',
      details: 'Brak ceny zakupu uniemożliwia dokładną kalkulację marży. Wprowadź cenę zakupu produktu w systemie Fakturownia, aby system mógł obliczyć rzeczywistą rentowność.',
    },
    HIGH_RETURN_RATE: {
      icon: '↩️',
      action: 'Zbadaj przyczyny zwrotów',
      details: 'Wysoki wskaźnik zwrotów (>10%). Sprawdź: (1) Czy opis produktu jest zgodny z rzeczywistością, (2) Czy zdjęcia nie wprowadzają w błąd, (3) Czy jakość produktu jest zadowalająca, (4) Skontaktuj się z dostawcą w sprawie jakości.',
    },
    WRONG_CATEGORY: {
      icon: '🏷️',
      action: 'Ustandaryzuj kategorię produktu',
      details: 'Ten sam produkt (ten sam EAN) jest w różnych kategoriach. Ustandaryzuj wszystkie oferty do jednej kategorii - najlepiej do tej z najniższą prowizją. Sprawdź też, czy aktualna kategoria ma niższą prowizję niż inne możliwości.',
    },
  };

  return suggestions[type];
}

// Specjalna sugestia dla kombinacji problemów
export function getCombinedSuggestion(types: ProblemType[]): ProblemSuggestion | null {
  // HIGH_ADS_COST + NO_SALES = natychmiast wyłącz reklamy
  if (types.includes('HIGH_ADS_COST') && types.includes('NO_SALES')) {
    return {
      icon: '🔴',
      action: 'NATYCHMIAST: Wyłącz promowanie',
      details: 'Płacisz za reklamy bez żadnej sprzedaży! To strata pieniędzy. Wyłącz kampanie reklamowe dla tej oferty i najpierw popraw konkurencyjność produktu (cena, opis, zdjęcia).',
    };
  }

  // NEGATIVE_MARGIN + HIGH_FEES = problem z kosztami
  if (types.includes('NEGATIVE_MARGIN') && types.includes('HIGH_FEES')) {
    return {
      icon: '⛔',
      action: 'KRYTYCZNE: Koszty przewyższają przychody',
      details: 'Wysokie opłaty Allegro powodują straty. Rozważ zmianę formy dostawy (np. SMART dla niższych kosztów), negocjację lepszej ceny zakupu lub znaczne podniesienie ceny sprzedaży.',
    };
  }

  return null;
}
