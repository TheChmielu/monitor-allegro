'use client';

import { useState, useEffect } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { formatCurrency } from '@/lib/utils';

interface OfferOption {
  id: string;
  name: string;
  price: number;
  purchasePrice: number | null;
  deliveryPrice: number | null;
  categoryId: string | null;
}

interface MarketData {
  offerCount: number;
  priceMin: number;
  priceMedian: number;
  priceMax: number;
  topOffers: { id: string; name: string; price: number; watchersCount: number }[];
  allegroSearchUrl: string;
}

interface ScoreResult {
  score: number;
  classification: 'NO_ADS' | 'TEST' | 'SCALE';
  classificationLabel: string;
  scores: {
    demand: number;
    competition: number;
    competitionPenalty: number;
    profitability: number;
    profitabilityPenalty: number;
    complementaryBonus: number;
  };
  margins: {
    commissionPLN: number;
    marginPLN: number;
    marginPct: number;
    beAcos: number;
    historicalAcos: number | null;
  };
  simulation: {
    acos: number;
    monthlyAdCost: number;
    monthlyProfit: number;
    maxMonthlyBudget: number;
    profitable: boolean;
  }[];
  risks: string[];
  estimatedMonthlyRevenue: number;
}

const classificationColors = {
  NO_ADS: 'bg-red-100 border-red-400 text-red-700',
  TEST: 'bg-yellow-100 border-yellow-400 text-yellow-800',
  SCALE: 'bg-green-100 border-green-400 text-green-700',
};

const classificationEmojis = {
  NO_ADS: '❌',
  TEST: '🟡',
  SCALE: '🟢',
};

function ScoreBar({ label, value, max = 5, penalty = 0 }: { label: string; value: number; max?: number; penalty?: number }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-28 text-slate-600">{label}</span>
      <div className="flex gap-1">
        {Array.from({ length: max }).map((_, i) => (
          <div key={i} className={`w-5 h-5 rounded ${i < value ? 'bg-blue-500' : 'bg-slate-200'}`} />
        ))}
      </div>
      <span className="font-medium text-slate-700">{value}/{max}</span>
      {penalty !== 0 && <span className="text-red-600 font-medium">{penalty}</span>}
    </div>
  );
}

export default function PotentialPage() {
  const [offers, setOffers] = useState<OfferOption[]>([]);
  const [selectedOffer, setSelectedOffer] = useState<OfferOption | null>(null);
  const [offerSearch, setOfferSearch] = useState('');

  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [allegroCommissionPct, setAllegroCommissionPct] = useState('8');
  const [deliveryCost, setDeliveryCost] = useState('4.99');
  const [isComplementary, setIsComplementary] = useState(false);

  const [phrase, setPhrase] = useState('');
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState('');
  const [top3Sales, setTop3Sales] = useState('');
  const [manualOfferCount, setManualOfferCount] = useState('');
  const [manualPriceMin, setManualPriceMin] = useState('');
  const [manualPriceMedian, setManualPriceMedian] = useState('');
  const [manualPriceMax, setManualPriceMax] = useState('');

  const [result, setResult] = useState<ScoreResult | null>(null);
  const [scoreLoading, setScoreLoading] = useState(false);
  const [scoreError, setScoreError] = useState('');

  useEffect(() => {
    fetch('/api/market/offers')
      .then((r) => r.json())
      .then(setOffers);
  }, []);

  function selectOffer(offer: OfferOption) {
    setSelectedOffer(offer);
    setSellingPrice(String(offer.price));
    setPurchasePrice(offer.purchasePrice != null ? String(offer.purchasePrice) : '');
    setDeliveryCost(offer.deliveryPrice != null ? String(offer.deliveryPrice) : '4.99');
    const autoPhrase = offer.name.split(' ').slice(0, 4).join(' ');
    setPhrase(autoPhrase);
    setMarketData(null);
    setResult(null);
    setManualOfferCount('');
    setManualPriceMin('');
    setManualPriceMedian('');
    setManualPriceMax('');
    setTop3Sales('');
    setScoreError('');
  }

  const allegroSearchUrl = phrase.trim()
    ? `https://allegro.pl/listing?string=${encodeURIComponent(phrase.trim())}`
    : null;

  const filteredOffers = offerSearch.trim()
    ? offers.filter((o) => o.name.toLowerCase().includes(offerSearch.toLowerCase()))
    : offers;

  async function fetchMarket() {
    if (!phrase.trim()) return;
    setMarketLoading(true);
    setMarketError('');
    try {
      const res = await fetch(`/api/market/research?phrase=${encodeURIComponent(phrase.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 || (data.error && data.error.includes('403'))) {
          throw new Error('Allegro API — brak dostępu (403). Wprowadź dane ręcznie lub skonfiguruj uprawnienia aplikacji w Allegro Developer Portal.');
        }
        throw new Error(data.error);
      }
      setMarketData(data);
      setManualOfferCount(String(data.offerCount));
      if (data.priceMin) setManualPriceMin(String(data.priceMin));
      if (data.priceMedian) setManualPriceMedian(String(data.priceMedian));
      if (data.priceMax) setManualPriceMax(String(data.priceMax));
    } catch (e) {
      setMarketError(e instanceof Error ? e.message : 'Błąd pobierania danych');
    } finally {
      setMarketLoading(false);
    }
  }

  async function calculate() {
    const pp = parseFloat(purchasePrice);
    const sp = parseFloat(sellingPrice);
    const comm = parseFloat(allegroCommissionPct);
    const del = parseFloat(deliveryCost);
    const sales = parseFloat(top3Sales);
    const offersCount = parseFloat(manualOfferCount);

    if (!pp || !sp) {
      setScoreError('Brak ceny zakupu lub sprzedaży — uzupełnij dane oferty');
      return;
    }
    if (!sales) {
      setScoreError('Podaj sprzedaż top 3 ofert (szt/mies)');
      return;
    }
    setScoreLoading(true);
    setScoreError('');
    setResult(null);
    try {
      const effectiveOfferCount = offersCount || (marketData?.offerCount ?? 0);
      const effectivePriceMedian =
        parseFloat(manualPriceMedian) || marketData?.priceMedian || 0;

      const res = await fetch('/api/market/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purchasePrice: pp,
          sellingPrice: sp,
          allegroCommissionPct: comm || 8,
          deliveryCost: del || 0,
          top3MonthlySales: sales,
          offerCount: effectiveOfferCount,
          priceMedian: effectivePriceMedian,
          isComplementary,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult(data);
    } catch (e) {
      setScoreError(e instanceof Error ? e.message : 'Błąd obliczania');
    } finally {
      setScoreLoading(false);
    }
  }

  return (
    <div>
      <Header title="Ocena potencjału reklamy" />

      {/* Step 1: Select offer */}
      <Card className="mb-6">
        <CardHeader>
          <h3 className="font-semibold">1. Wybierz ofertę</h3>
          <p className="text-xs text-slate-500">Dane zostaną auto-uzupełnione z bazy</p>
        </CardHeader>
        <CardContent>
          <input
            type="text"
            value={offerSearch}
            onChange={(e) => setOfferSearch(e.target.value)}
            placeholder="Szukaj po nazwie..."
            className="w-full border border-slate-300 rounded px-3 py-2 text-sm mb-3"
          />
          <div className="max-h-48 overflow-y-auto border border-slate-200 rounded divide-y">
            {filteredOffers.length === 0 && (
              <p className="text-sm text-slate-400 p-3">Brak aktywnych ofert w bazie</p>
            )}
            {filteredOffers.map((offer) => (
              <button
                key={offer.id}
                onClick={() => selectOffer(offer)}
                className={`w-full text-left px-3 py-2 text-sm hover:bg-slate-50 transition-colors flex justify-between items-center ${
                  selectedOffer?.id === offer.id ? 'bg-blue-50 font-medium text-blue-700' : ''
                }`}
              >
                <span className="line-clamp-1 flex-1">{offer.name}</span>
                <span className="text-slate-500 ml-4 shrink-0">{formatCurrency(offer.price)}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {selectedOffer && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* Section A: Offer data */}
            <Card>
              <CardHeader>
                <h3 className="font-semibold">2. Dane oferty</h3>
                <p className="text-xs text-slate-500">Auto-uzupełnione — możesz edytować</p>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-500 block mb-1">Cena zakupu netto (zł)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={purchasePrice}
                        onChange={(e) => setPurchasePrice(e.target.value)}
                        placeholder={selectedOffer.purchasePrice == null ? 'brak w bazie' : ''}
                        className={`w-full border rounded px-2 py-1.5 text-sm ${
                          !purchasePrice ? 'border-orange-300 bg-orange-50' : 'border-slate-300'
                        }`}
                      />
                      {!purchasePrice && (
                        <p className="text-xs text-orange-600 mt-0.5">Brak ceny zakupu w bazie — wpisz ręcznie</p>
                      )}
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 block mb-1">Cena sprzedaży (zł)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(e.target.value)}
                        className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-500 block mb-1">Prowizja Allegro (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="30"
                        step="0.5"
                        value={allegroCommissionPct}
                        onChange={(e) => setAllegroCommissionPct(e.target.value)}
                        className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 block mb-1">Koszt dostawy (zł)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={deliveryCost}
                        onChange={(e) => setDeliveryCost(e.target.value)}
                        className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isComplementary}
                      onChange={(e) => setIsComplementary(e.target.checked)}
                      className="rounded"
                    />
                    Produkt komplementarny do bestsellera (+2 pkt)
                  </label>
                </div>
              </CardContent>
            </Card>

            {/* Section B: Market data */}
            <Card>
              <CardHeader>
                <h3 className="font-semibold">3. Dane rynkowe</h3>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={phrase}
                      onChange={(e) => setPhrase(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && fetchMarket()}
                      placeholder="Fraza wyszukiwania"
                      className="flex-1 border border-slate-300 rounded px-2 py-1.5 text-sm"
                    />
                    <button
                      onClick={fetchMarket}
                      disabled={marketLoading || !phrase.trim()}
                      className="px-3 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
                    >
                      {marketLoading ? '...' : 'Pobierz z Allegro'}
                    </button>
                  </div>

                  {allegroSearchUrl && (
                    <a
                      href={allegroSearchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline text-xs block"
                    >
                      → Otwórz wyniki na Allegro (uzupełnij dane ręcznie)
                    </a>
                  )}

                  {marketError && (
                    <p className="text-orange-700 text-xs bg-orange-50 border border-orange-200 rounded p-2">
                      {marketError}
                    </p>
                  )}

                  {marketData && !marketError && (
                    <div className="bg-slate-50 rounded p-3 text-sm space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Ofert w wynikach:</span>
                        <span className="font-medium">{marketData.offerCount.toLocaleString('pl-PL')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Ceny min / med / max:</span>
                        <span className="font-medium">
                          {formatCurrency(marketData.priceMin)} / {formatCurrency(marketData.priceMedian)} / {formatCurrency(marketData.priceMax)}
                        </span>
                      </div>
                      {marketData.topOffers.length > 0 && (
                        <div className="pt-1 space-y-0.5">
                          {marketData.topOffers.slice(0, 3).map((o) => (
                            <div key={o.id} className="flex justify-between text-xs text-slate-500">
                              <span className="line-clamp-1 flex-1">{o.name}</span>
                              <span className="ml-2 shrink-0">{formatCurrency(o.price)} · {o.watchersCount} obs.</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Manual market fields — always visible */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-500 block mb-1">
                        Sprzedaż top 3 (szt/mies)
                        <span className="text-slate-400 ml-1" title="Suma sprzedaży 3 najlepszych ofert — odczytaj z Allegro ('X sprzedanych')">ⓘ</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={top3Sales}
                        onChange={(e) => setTop3Sales(e.target.value)}
                        placeholder="np. 85"
                        className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 block mb-1">Liczba ofert</label>
                      <input
                        type="number"
                        min="0"
                        value={manualOfferCount}
                        onChange={(e) => setManualOfferCount(e.target.value)}
                        placeholder={marketData ? String(marketData.offerCount) : 'z Allegro lub ręcznie'}
                        className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-xs text-slate-500 block mb-1">Cena min (zł)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={manualPriceMin}
                        onChange={(e) => setManualPriceMin(e.target.value)}
                        placeholder={marketData ? String(marketData.priceMin) : '—'}
                        className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 block mb-1">Cena med. (zł)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={manualPriceMedian}
                        onChange={(e) => setManualPriceMedian(e.target.value)}
                        placeholder={marketData ? String(marketData.priceMedian) : '—'}
                        className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 block mb-1">Cena max (zł)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={manualPriceMax}
                        onChange={(e) => setManualPriceMax(e.target.value)}
                        placeholder={marketData ? String(marketData.priceMax) : '—'}
                        className="w-full border border-slate-300 rounded px-2 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="flex justify-center mb-8">
            <button
              onClick={calculate}
              disabled={scoreLoading}
              className="px-8 py-3 bg-slate-800 text-white rounded-lg text-base font-semibold hover:bg-slate-900 disabled:opacity-40"
            >
              {scoreLoading ? 'Obliczam...' : 'Oceń potencjał reklamy'}
            </button>
          </div>

          {scoreError && (
            <div className="bg-red-50 border border-red-200 rounded p-3 text-red-600 text-sm mb-6">
              {scoreError}
            </div>
          )}

          {result && (
            <div className="space-y-6">
              <div className={`border-2 rounded-xl p-6 ${classificationColors[result.classification]}`}>
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div>
                    <div className="text-5xl font-bold mb-1">
                      {classificationEmojis[result.classification]} {result.score} / 15
                    </div>
                    <div className="text-xl font-semibold">{result.classificationLabel}</div>
                    <div className="text-sm mt-1 opacity-80 line-clamp-1">{selectedOffer.name}</div>
                  </div>
                  <div className="text-right text-sm">
                    <div>Marża: <strong>{result.margins.marginPct.toFixed(1)}%</strong> ({formatCurrency(result.margins.marginPLN)})</div>
                    <div>BE ACOS: <strong>{result.margins.beAcos.toFixed(1)}%</strong></div>
                    {result.margins.historicalAcos !== null && (
                      <div>Hist. ACOS: <strong>{result.margins.historicalAcos.toFixed(1)}%</strong></div>
                    )}
                    <div className="mt-1 text-xs opacity-75">Prowizja: {formatCurrency(result.margins.commissionPLN)}</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader><h3 className="font-semibold">Breakdown punktowy</h3></CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <ScoreBar label="Popyt" value={result.scores.demand} max={5} />
                      <ScoreBar label="Konkurencja" value={result.scores.competition} max={5} penalty={result.scores.competitionPenalty} />
                      <ScoreBar label="Rentowność" value={result.scores.profitability} max={5} penalty={result.scores.profitabilityPenalty} />
                      {result.scores.complementaryBonus > 0 && (
                        <div className="text-sm text-green-600 font-medium">
                          + {result.scores.complementaryBonus} pkt (produkt komplementarny)
                        </div>
                      )}
                      <div className="border-t pt-2 text-sm font-semibold flex justify-between">
                        <span>Suma</span>
                        <span>{result.score} pkt</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {result.risks.length > 0 && (
                  <Card>
                    <CardHeader><h3 className="font-semibold text-orange-600">Flagi ryzyka</h3></CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {result.risks.map((risk, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                            <span className="text-orange-500 mt-0.5">⚠</span>
                            {risk}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </div>

              <Card>
                <CardHeader>
                  <h3 className="font-semibold">
                    Symulacja zysku (est. przychód z reklam: {formatCurrency(result.estimatedMonthlyRevenue)}/mies)
                  </h3>
                  <p className="text-xs text-slate-500">~1/3 sprzedaży top 3 jako Twój potencjał przy pełnym budżecie</p>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-slate-500">
                          <th className="text-left py-2">ACOS</th>
                          <th className="text-right py-2">Wydatki/mies</th>
                          <th className="text-right py-2">Zysk/mies</th>
                          <th className="text-right py-2">Max budżet (BE)</th>
                          <th className="text-right py-2">Ocena</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.simulation.map((row) => (
                          <tr key={row.acos} className="border-b">
                            <td className="py-2 font-medium">{row.acos}%</td>
                            <td className="text-right">{formatCurrency(row.monthlyAdCost)}</td>
                            <td className={`text-right font-medium ${row.profitable ? 'text-green-600' : 'text-red-600'}`}>
                              {formatCurrency(row.monthlyProfit)}
                            </td>
                            <td className="text-right text-slate-500">{formatCurrency(row.maxMonthlyBudget)}</td>
                            <td className="text-right">{row.profitable ? '✅' : '❌'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
