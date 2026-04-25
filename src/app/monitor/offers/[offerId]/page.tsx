'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { Header } from '@/components/layout/Header';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { Spinner } from '@/components/ui/Spinner';
import { PeriodSelector, usePeriodRange, type PeriodKey } from '@/components/ui/PeriodSelector';
import { formatCurrency, formatNumber } from '@/lib/utils';
import { ArrowLeft, ChevronDown, ChevronUp, Pencil, Check, X, ExternalLink } from 'lucide-react';
import { InfoTooltip } from '@/components/ui/Tooltip';
import { getFeeTypeName, getFeeTypeDescription } from '@/lib/allegroFeeTypes';
import { getCategoryFeeInfo, getCategoryOptimizationSuggestion, calculatePotentialSavings, getSuggestedCategories, calculateCommission, formatCommissionRule } from '@/lib/allegroCategoryFees';
import Link from 'next/link';

interface Offer {
  id: string;
  name: string;
  price: number;
  stock: number;
  status: string;
  visits: number;
  watchers: number;
  imageUrl: string | null;
  externalId: string | null;
  purchasePrice: number | null;
  taxRate: number | null;
  ean: string | null;
  categoryId: string | null;
  categoryPath: string | null;
}

interface BillingEntry {
  id: string;
  type: string;
  amount: number;
  description: string | null;
  occurredAt: string;
}

interface MarginSnapshot {
  revenue: number;
  fees: number;
  purchaseCost: number;
  margin: number;
  marginPct: number;
  periodStart: string;
  periodEnd: string;
}

interface Breakdown {
  revenue: {
    brutto: number;
    netto: number;
    vatRate: number;
    orders: Array<{
      orderId: string;
      paidAt: string;
      buyerLogin: string | null;
      quantity: number;
      unitPriceBrutto: number;
      unitPriceNetto: number;
      subtotalBrutto: number;
      subtotalNetto: number;
      currency: string;
      originalSubtotalBrutto?: number;
    }>;
  };
  purchaseCost: {
    netto: number;
    pricePerUnit: number;
    quantity: number;
  };
  fees: {
    total: number;
    netto: number;
    direct: number;
    orderLevel: number;
    adsPromo: number;
    byType: Array<{
      type: string;
      count: number;
      total: number;
      items: Array<{
        id: string;
        amount: number;
        description: string | null;
        occurredAt: string;
        orderId?: string;
      }>;
    }>;
  };
}

export default function OfferDetailPage() {
  const params = useParams();
  const offerId = params.offerId as string;
  const [offer, setOffer] = useState<Offer | null>(null);
  const [billing, setBilling] = useState<BillingEntry[]>([]);
  const [margin, setMargin] = useState<MarginSnapshot | null>(null);
  const [quantitySold, setQuantitySold] = useState(0);
  const [breakdown, setBreakdown] = useState<Breakdown | null>(null);
  const [orderStats, setOrderStats] = useState<{ total: number; cancelled: number; returned: number; valid: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [marginLoading, setMarginLoading] = useState(false);
  const [period, setPeriod] = useState<PeriodKey>('this_month');
  const [categoryName, setCategoryName] = useState<string>('');
  const range = usePeriodRange(period);

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    revenue: false,
    purchaseCost: false,
    fees: false,
  });

  // Edit purchase price states
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [editPurchasePrice, setEditPurchasePrice] = useState('');
  const [editTaxRate, setEditTaxRate] = useState('23');
  const [isSavingPrice, setIsSavingPrice] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const [offerDetailRes, billingRes] = await Promise.all([
        fetch(`/api/offer/${offerId}?start=${range.start}&end=${range.end}`),
        fetch(`/api/allegro/billing?offerId=${offerId}&limit=100`),
      ]);

      if (offerDetailRes.ok) {
        const offerDetail = await offerDetailRes.json();
        setOffer(offerDetail.offer);
        setMargin(offerDetail.margin);
        setQuantitySold(offerDetail.quantitySold ?? 0);
        setBreakdown(offerDetail.breakdown ?? null);
        setOrderStats(offerDetail.orderStats ?? null);
      }

      const billingData = await billingRes.json();
      setBilling(billingData.entries ?? []);
      setLoading(false);
    }
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerId]);

  // Set category name from stored path (DB) or fall back to live API call
  useEffect(() => {
    if (!offer) return;

    if (offer.categoryPath) {
      // Use stored path — reliable, no extra API call
      setCategoryName(offer.categoryPath);
      return;
    }

    if (!offer.categoryId) {
      setCategoryName('');
      return;
    }

    // Fallback: fetch live from Allegro API (for offers not yet synced with category path)
    async function fetchCategoryName() {
      try {
        const res = await fetch(`/api/allegro/category/${offer!.categoryId}`);
        if (res.ok) {
          const data = await res.json();
          setCategoryName(data.name || '');
        } else {
          setCategoryName('');
        }
      } catch (error) {
        console.error('Failed to fetch category name:', error);
        setCategoryName('');
      }
    }

    fetchCategoryName();
  }, [offer?.categoryId, offer?.categoryPath]);

  const reloadMargin = useCallback(async () => {
    setMarginLoading(true);
    const res = await fetch(`/api/offer/${offerId}?start=${range.start}&end=${range.end}`);
    if (res.ok) {
      const data = await res.json();
      setMargin(data.margin);
      setQuantitySold(data.quantitySold ?? 0);
      setBreakdown(data.breakdown ?? null);
      setOrderStats(data.orderStats ?? null);
    }
    setMarginLoading(false);
  }, [offerId, range.start, range.end]);

  useEffect(() => {
    if (!loading) {
      reloadMargin();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.start, range.end]);

  // Edit purchase price handlers
  const handleEditClick = () => {
    setEditPurchasePrice(offer?.purchasePrice?.toString() ?? '');
    setEditTaxRate(offer?.taxRate?.toString() ?? '23');
    setIsEditingPrice(true);
  };

  const handleCancelEdit = () => {
    setIsEditingPrice(false);
    setEditPurchasePrice('');
    setEditTaxRate('23');
  };

  const handleSavePrice = async () => {
    if (!offerId) return;

    setIsSavingPrice(true);
    try {
      const purchasePrice = editPurchasePrice ? parseFloat(editPurchasePrice) : null;
      const taxRate = editTaxRate ? parseFloat(editTaxRate) : 23;

      const response = await fetch(`/api/offer/${offerId}/purchase-price`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purchasePrice, taxRate }),
      });

      if (!response.ok) throw new Error('Failed to update');

      const updated = await response.json();

      // Update local state
      setOffer(prev => prev ? { ...prev, purchasePrice: updated.purchasePrice, taxRate: updated.taxRate } : null);
      setIsEditingPrice(false);

      // Reload margin calculations
      await reloadMargin();
    } catch (error) {
      console.error('Error saving purchase price:', error);
      alert('Nie udało się zapisać ceny zakupu');
    } finally {
      setIsSavingPrice(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  const billingColumns = [
    {
      key: 'occurredAt',
      header: 'Data',
      render: (e: BillingEntry) => new Date(e.occurredAt).toLocaleDateString('pl-PL'),
    },
    {
      key: 'type',
      header: 'Typ',
      render: (e: BillingEntry) => e.description ?? e.type,
    },
    {
      key: 'amount',
      header: 'Kwota',
      render: (e: BillingEntry) => (
        <span className={e.amount < 0 ? 'text-red-600' : 'text-green-600'}>
          {formatCurrency(e.amount)}
        </span>
      ),
    },
  ];

  return (
    <div>
      <Link href="/monitor/offers" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-blue-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Powrót do listy
      </Link>

      <div className="flex items-center justify-between mb-6">
        <Header title={offer?.name ?? 'Oferta'} />
        {offer && (
          <a
            href={`https://allegro.pl/oferta/${offer.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors font-medium"
            title="Otwórz ofertę na Allegro"
          >
            <ExternalLink className="w-5 h-5" />
            Zobacz na Allegro
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card>
          <CardHeader><h3 className="font-semibold">Szczegóły</h3></CardHeader>
          <CardContent>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">ID</dt>
                <dd className="font-mono">{offer?.id}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Cena</dt>
                <dd>{formatCurrency(offer?.price ?? 0)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Stock</dt>
                <dd>{formatNumber(offer?.stock ?? 0)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd><Badge variant={offer?.status === 'ACTIVE' ? 'success' : 'warning'}>{offer?.status}</Badge></dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Wizyty</dt>
                <dd>{formatNumber(offer?.visits ?? 0)}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-slate-500 text-sm">Kategoria</dt>
                <dd className="text-right">
                  {categoryName ? (
                    <div className="space-y-1">
                      <div className="text-blue-600 text-xs font-medium">{categoryName}</div>
                      {(() => {
                        const feeInfo = getCategoryFeeInfo(categoryName);
                        return feeInfo ? (
                          <div className="flex items-center justify-end gap-1">
                            <span className="text-xs text-slate-600">
                              Prowizja: {formatCommissionRule(feeInfo.rule)}
                            </span>
                            <InfoTooltip text={feeInfo.description} />
                          </div>
                        ) : null;
                      })()}
                    </div>
                  ) : offer?.categoryId ? (
                    <span className="text-slate-400 text-xs">Ładowanie...</span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">EAN</dt>
                <dd>{offer?.ean ?? '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">SKU</dt>
                <dd>{offer?.externalId ?? '—'}</dd>
              </div>
              <div className="flex justify-between items-center">
                <dt className="text-slate-500">Cena zakupu (netto)</dt>
                {!isEditingPrice ? (
                  <dd className="flex items-center gap-2">
                    <span className={offer?.purchasePrice ? 'font-medium' : 'text-slate-400'}>
                      {offer?.purchasePrice ? formatCurrency(offer.purchasePrice) : 'brak'}
                    </span>
                    <button
                      onClick={handleEditClick}
                      className="text-blue-600 hover:text-blue-800 transition-colors p-1"
                      title="Edytuj cenę zakupu"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </dd>
                ) : (
                  <dd className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      value={editPurchasePrice}
                      onChange={(e) => setEditPurchasePrice(e.target.value)}
                      placeholder="Cena netto"
                      className="w-24 px-2 py-1 text-sm border rounded"
                      disabled={isSavingPrice}
                    />
                    <span className="text-sm text-slate-500">zł</span>
                    <button
                      onClick={handleSavePrice}
                      disabled={isSavingPrice}
                      className="text-green-600 hover:text-green-800 transition-colors p-1 disabled:opacity-50"
                      title="Zapisz"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      onClick={handleCancelEdit}
                      disabled={isSavingPrice}
                      className="text-red-600 hover:text-red-800 transition-colors p-1 disabled:opacity-50"
                      title="Anuluj"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </dd>
                )}
              </div>
              {isEditingPrice && (
                <div className="flex justify-between items-center mt-2 pt-2 border-t border-slate-200">
                  <dt className="text-slate-500 text-sm">Stawka VAT (%)</dt>
                  <dd className="flex items-center gap-2">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={editTaxRate}
                      onChange={(e) => setEditTaxRate(e.target.value)}
                      className="w-16 px-2 py-1 text-sm border rounded"
                      disabled={isSavingPrice}
                    />
                    <span className="text-sm text-slate-500">%</span>
                  </dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-1">
                Marża ({range.label.toLowerCase()})
                <InfoTooltip text="Marża = (przychód − koszt zakupu brutto − opłaty Allegro) ÷ przychód × 100%. Koszt zakupu brutto = cena netto × (1 + stawka VAT)." />
              </h3>
            </div>
            <PeriodSelector value={period} onChange={setPeriod} />
          </CardHeader>
          <CardContent>
            {marginLoading ? (
              <div className="flex justify-center py-8">
                <Spinner className="w-6 h-6" />
              </div>
            ) : margin ? (
              <div className="space-y-6">
                {/* Główna metryka - Marża NETTO */}
                {(() => {
                  // Use live breakdown values — snapshot can be stale if revenue was wrong at sync time
                  // Zysk netto = przychód netto - zakup netto - opłaty netto (fees.netto = fees / VAT multiplier by country)
                  const nettoMargin = breakdown
                    ? breakdown.revenue.netto - breakdown.purchaseCost.netto - breakdown.fees.netto
                    : margin.margin;
                  const marginPctLive = breakdown && breakdown.revenue.netto > 0
                    ? ((breakdown.revenue.netto - breakdown.purchaseCost.netto - breakdown.fees.netto) / breakdown.revenue.netto) * 100
                    : margin.marginPct;
                  const isPositive = nettoMargin >= 0;

                  return (
                    <div className={`bg-gradient-to-r ${isPositive ? 'from-green-50 to-emerald-50 border-green-500' : 'from-red-50 to-rose-50 border-red-500'} border-2 rounded-lg p-6`}>
                      <div className="text-center">
                        <p className={`text-sm font-semibold ${isPositive ? 'text-green-700' : 'text-red-700'} uppercase tracking-wide mb-2`}>
                          {isPositive ? '💰' : '🚨'} Marża Netto (Najważniejsza Metryka)
                        </p>
                        <p className={`text-5xl font-black mb-1 ${marginPctLive >= 20 ? 'text-green-600' : marginPctLive >= 0 ? 'text-yellow-600' : 'text-red-600'}`}>
                          {marginPctLive.toFixed(1)}%
                        </p>
                        <p className={`text-2xl font-bold mb-2 ${isPositive ? 'text-green-700' : 'text-red-700'}`}>
                          {formatCurrency(nettoMargin)}
                        </p>
                        <p className="text-sm text-slate-600">
                          Sprzedane: {quantitySold} szt.
                        </p>
                        {orderStats && orderStats.total > 0 && (
                          <p className="text-xs text-slate-500 mt-1">
                            Zamówienia: {orderStats.valid} zrealizowanych
                            {orderStats.cancelled > 0 && (
                              <span className="text-red-600 font-semibold"> • {orderStats.cancelled} anulowań</span>
                            )}
                            {orderStats.returned > 0 && (
                              <span className="text-orange-600 font-semibold"> • {orderStats.returned} zwrotów</span>
                            )}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Szczegółowe KPI - brutto/netto */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-sm text-slate-500 mb-2">Przychód</p>
                    <p className="text-2xl font-bold text-slate-900">
                      {formatCurrency(breakdown ? breakdown.revenue.brutto : margin.revenue)}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">brutto</p>
                    {breakdown && (
                      <>
                        <p className="text-lg font-semibold text-green-700 mt-2">{formatCurrency(breakdown.revenue.netto)}</p>
                        <p className="text-xs text-slate-500">netto (bez VAT {breakdown.revenue.vatRate}%)</p>
                      </>
                    )}
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-sm text-slate-500 mb-2">Koszt zakupu</p>
                    <p className="text-2xl font-bold text-orange-600">
                      {formatCurrency(breakdown
                        ? breakdown.purchaseCost.netto * (1 + breakdown.revenue.vatRate / 100)
                        : margin.purchaseCost)}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">brutto</p>
                    {breakdown && (
                      <>
                        <p className="text-lg font-semibold text-orange-700 mt-2">{formatCurrency(breakdown.purchaseCost.netto)}</p>
                        <p className="text-xs text-slate-500">netto (cena z Fakturowni)</p>
                      </>
                    )}
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-sm text-slate-500 mb-2">Opłaty Allegro</p>
                    <p className="text-2xl font-bold text-red-600">
                      {formatCurrency(breakdown ? breakdown.fees.total : margin.fees)}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">prowizje + dostawa + ads</p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-sm text-slate-500 mb-2">Marża netto</p>
                    {(() => {
                      const liveProfit = breakdown
                        ? breakdown.revenue.netto - breakdown.purchaseCost.netto - breakdown.fees.netto
                        : margin.margin;
                      const marginPct = breakdown && breakdown.revenue.netto > 0
                        ? (liveProfit / breakdown.revenue.netto) * 100
                        : margin.marginPct;
                      return (
                        <>
                          <p className={`text-2xl font-bold ${marginPct >= 20 ? 'text-emerald-600' : marginPct >= 0 ? 'text-yellow-600' : 'text-red-600'}`}>
                            {marginPct.toFixed(1)}%
                          </p>
                          <p className="text-lg font-semibold text-slate-700 mt-1">{formatCurrency(liveProfit)}</p>
                          <p className="text-xs text-slate-500">zysk netto</p>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-400 py-4">Brak danych marży dla wybranego okresu</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Category Analysis & Optimization */}
      {categoryName && margin && (
        <Card className="mb-6">
          <CardHeader>
            <h3 className="font-semibold">📊 Analiza kategorii i optymalizacja prowizji</h3>
          </CardHeader>
          <CardContent>
            {(() => {
              const feeInfo = getCategoryFeeInfo(categoryName);
              const suggestion = getCategoryOptimizationSuggestion(categoryName);
              const suggestedCategories = getSuggestedCategories(categoryName);

              if (!feeInfo) return null;

              // Prowizja od 1 sztuki: naliczana od ceny brutto oferty
              const offerPriceBrutto = offer?.price ?? 0;
              const commissionPerUnit = calculateCommission(offerPriceBrutto, categoryName);
              // Prowizja łącznie za sprzedane sztuki w okresie (przychód brutto jako podstawa)
              const estimatedCommissionTotal = calculateCommission(margin.revenue, categoryName);

              // Use the best suggested category for savings calculation
              const bestSuggestion = suggestedCategories.length > 0 ? suggestedCategories[0] : null;
              const targetRate = bestSuggestion ? bestSuggestion.rate : 5;
              const savings = calculatePotentialSavings(margin.revenue, categoryName, targetRate);

              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <p className="text-sm text-blue-700 mb-1">Obecna kategoria</p>
                      <p className="text-xs text-blue-600 font-medium mb-2">{categoryName}</p>
                      <p className="text-lg font-bold text-blue-900">{formatCommissionRule(feeInfo.rule)}</p>
                      <p className="text-xs text-blue-600 mt-1">stawka prowizji (netto)</p>
                      <p className="text-xs text-blue-500 mt-1">za szt.: ~{formatCurrency(commissionPerUnit)} netto</p>
                    </div>
                    <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                      <p className="text-sm text-orange-700 mb-1">Szacowana prowizja</p>
                      <p className="text-xs text-orange-600 mb-2">od przychodu brutto w okresie</p>
                      <p className="text-2xl font-bold text-orange-900">{formatCurrency(estimatedCommissionTotal)}</p>
                      <p className="text-xs text-orange-600 mt-1">(netto, od {formatCurrency(margin.revenue)} brutto)</p>
                    </div>
                    {savings.savings > 0 && bestSuggestion && (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                        <p className="text-sm text-green-700 mb-1">Potencjalna oszczędność</p>
                        <p className="text-xs text-green-600 mb-2 font-medium">{bestSuggestion.path}</p>
                        <p className="text-2xl font-bold text-green-900">{formatCurrency(savings.savings)}</p>
                        <p className="text-xs text-green-600 mt-1">(-{savings.savingsPercent.toFixed(0)}% prowizji, {bestSuggestion.rate}% zamiast {feeInfo.commissionRate}%)</p>
                      </div>
                    )}
                  </div>

                  {suggestion && (
                    <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded">
                      <p className="text-sm text-amber-900 whitespace-pre-line">{suggestion}</p>
                    </div>
                  )}

                  {feeInfo.commissionRate <= 6 && (
                    <div className="bg-green-50 border-l-4 border-green-400 p-4 rounded">
                      <p className="text-sm text-green-900">
                        Ta kategoria ma jedną z niższych prowizji na Allegro ({feeInfo.commissionRate}%).
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}
          </CardContent>
        </Card>
      )}

      {/* Margin Breakdown */}
      {breakdown && margin && (
        <Card className="mb-6">
          <CardHeader>
            <h3 className="font-semibold">Szczegółowy breakdown marży</h3>
            <p className="text-sm text-slate-500 mt-1">
              Kliknij na sekcję aby zobaczyć szczegóły kalkulacji
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Revenue Breakdown */}
            <div className="border rounded-lg overflow-hidden">
              <button
                onClick={() => setExpandedSections((prev) => ({ ...prev, revenue: !prev.revenue }))}
                className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-slate-900">Przychód (netto)</span>
                  <span className="text-xl font-bold text-green-600">{formatCurrency(breakdown.revenue.netto)}</span>
                  <Badge variant="default">{breakdown.revenue.orders.length} zamówień</Badge>
                </div>
                {expandedSections.revenue ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
              </button>
              {expandedSections.revenue && (
                <div className="p-4 space-y-2">
                  <div className="bg-blue-50 p-3 rounded mb-3 text-sm text-slate-700">
                    <p><strong>Przychód brutto:</strong> {formatCurrency(breakdown.revenue.brutto)}</p>
                    <p><strong>VAT {breakdown.revenue.vatRate}%:</strong> {formatCurrency(breakdown.revenue.brutto - breakdown.revenue.netto)}</p>
                    <p className="font-semibold text-green-700"><strong>Przychód netto:</strong> {formatCurrency(breakdown.revenue.netto)}</p>
                  </div>
                  {breakdown.revenue.orders.map((order) => (
                    <div key={order.orderId} className="flex items-center justify-between py-2 px-3 bg-slate-50 rounded">
                      <div className="flex-1">
                        <p className="text-sm font-medium text-slate-900">
                          Zamówienie #{order.orderId.slice(0, 8)}
                          {order.currency !== 'PLN' && (
                            <span className="ml-2"><Badge variant="warning">{order.currency}</Badge></span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(order.paidAt).toLocaleDateString('pl-PL')} • {order.buyerLogin ?? 'Brak danych'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-slate-700">
                          {order.quantity} × {formatCurrency(order.unitPriceNetto)} (netto)
                        </p>
                        {order.currency !== 'PLN' && order.originalSubtotalBrutto && (
                          <p className="text-xs text-amber-600">
                            Oryginał: {order.originalSubtotalBrutto.toFixed(2)} {order.currency}
                          </p>
                        )}
                        <p className="text-xs text-slate-500">brutto: {formatCurrency(order.subtotalBrutto)}</p>
                        <p className="text-sm font-semibold text-slate-900">{formatCurrency(order.subtotalNetto)} netto</p>
                      </div>
                    </div>
                  ))}
                  <div className="border-t pt-2 mt-2 flex justify-between items-center">
                    <span className="text-sm font-semibold text-slate-700">Suma netto:</span>
                    <span className="text-lg font-bold text-green-600">{formatCurrency(breakdown.revenue.netto)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Purchase Cost Breakdown */}
            <div className="border rounded-lg overflow-hidden">
              <button
                onClick={() => setExpandedSections((prev) => ({ ...prev, purchaseCost: !prev.purchaseCost }))}
                className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-slate-900">Koszt zakupu (netto)</span>
                  <span className="text-xl font-bold text-orange-600">{formatCurrency(breakdown.purchaseCost.netto)}</span>
                </div>
                {expandedSections.purchaseCost ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
              </button>
              {expandedSections.purchaseCost && (
                <div className="p-4 space-y-3">
                  <div className="flex justify-between py-2 border-b">
                    <span className="text-sm text-slate-600">Cena zakupu (netto) za sztukę:</span>
                    <span className="text-sm font-medium">{formatCurrency(breakdown.purchaseCost.pricePerUnit)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b">
                    <span className="text-sm text-slate-600">Ilość sprzedana:</span>
                    <span className="text-sm font-medium">{breakdown.purchaseCost.quantity} szt.</span>
                  </div>
                  <div className="flex justify-between items-center pt-2 bg-orange-50 -mx-4 px-4 py-3">
                    <span className="text-sm font-semibold text-slate-700">
                      Koszt netto (suma):
                    </span>
                    <span className="text-lg font-bold text-orange-600">{formatCurrency(breakdown.purchaseCost.netto)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Fees Breakdown */}
            <div className="border rounded-lg overflow-hidden">
              <button
                onClick={() => setExpandedSections((prev) => ({ ...prev, fees: !prev.fees }))}
                className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-slate-900">Opłaty Allegro</span>
                  <span className="text-xl font-bold text-red-600">{formatCurrency(breakdown.fees.total)}</span>
                  <Badge variant="default">{breakdown.fees.byType.length} typów</Badge>
                </div>
                {expandedSections.fees ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
              </button>
              {expandedSections.fees && (
                <div className="p-4 space-y-3">
                  <div className="bg-red-50 p-3 rounded mb-3 text-sm">
                    <p className="flex justify-between"><span>Opłaty bezpośrednie (przypisane do oferty):</span> <strong>{formatCurrency(-breakdown.fees.direct)}</strong></p>
                    <p className="flex justify-between"><span>Opłaty order-level (proporcja):</span> <strong>{formatCurrency(breakdown.fees.orderLevel)}</strong></p>
                    <p className="flex justify-between"><span>Reklamy/Promowanie (proporcja):</span> <strong>{formatCurrency(-breakdown.fees.adsPromo)}</strong></p>
                    <p className="flex justify-between border-t mt-2 pt-2 text-red-700"><span className="font-bold">Suma:</span> <strong>{formatCurrency(-breakdown.fees.total)}</strong></p>
                  </div>
                  {breakdown.fees.byType.map((feeType) => {
                    const isCredit = feeType.total < 0;
                    return (
                    <div key={feeType.type} className="border-b pb-3 last:border-0">
                      <div className="flex justify-between items-center mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {getFeeTypeName(feeType.type)}
                          </span>
                          <InfoTooltip text={`${getFeeTypeDescription(feeType.type)} (kod: ${feeType.type})`} />
                        </div>
                        <div className="text-right">
                          <span className={`text-sm font-bold ${isCredit ? 'text-green-600' : 'text-red-600'}`}>
                            {isCredit ? '+' : ''}{formatCurrency(Math.abs(feeType.total))}
                          </span>
                          <span className="text-xs text-slate-500 ml-2">({feeType.count}×)</span>
                        </div>
                      </div>
                      <div className="space-y-1 pl-3">
                        {feeType.items.map((item, idx) => {
                          const itemIsCredit = item.amount < 0;
                          return (
                          <div key={`${item.id}-${idx}`} className="flex justify-between text-xs">
                            <span className="flex-1 text-slate-600">{item.description ?? item.id.slice(0, 8)}</span>
                            <span className={`ml-2 ${itemIsCredit ? 'text-green-600' : 'text-slate-600'}`}>
                              {itemIsCredit ? '+' : ''}{formatCurrency(Math.abs(item.amount))}
                            </span>
                          </div>
                          );
                        })}
                      </div>
                    </div>
                    );
                  })}
                  <div className="border-t pt-2 mt-2 flex justify-between items-center">
                    <span className="text-sm font-semibold text-slate-700">Suma opłat przypisanych:</span>
                    <span className="text-lg font-bold text-red-600">{formatCurrency(breakdown.fees.total)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Final Calculation */}
            <div className="border-2 border-purple-200 rounded-lg p-4 bg-purple-50">
              <h4 className="font-semibold text-slate-900 mb-3">Kalkulacja końcowa (wartości netto):</h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Przychód netto:</span>
                  <span className="font-medium text-green-600">+{formatCurrency(breakdown.revenue.netto)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Koszt zakupu netto:</span>
                  <span className="font-medium text-orange-600">−{formatCurrency(breakdown.purchaseCost.netto)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Opłaty Allegro netto:</span>
                  <span className="font-medium text-red-600">−{formatCurrency(breakdown.fees.netto)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Opłaty brutto (z VAT):</span>
                  <span>−{formatCurrency(breakdown.fees.total)}</span>
                </div>
                <div className="border-t-2 border-purple-300 pt-2 mt-2 flex justify-between items-center">
                  <span className="font-bold text-slate-900">Zysk netto:</span>
                  <span className={`text-xl font-bold ${(breakdown.revenue.netto - breakdown.purchaseCost.netto - breakdown.fees.netto) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatCurrency(breakdown.revenue.netto - breakdown.purchaseCost.netto - breakdown.fees.netto)}
                  </span>
                </div>
                {(() => {
                  const profit = breakdown.revenue.netto - breakdown.purchaseCost.netto - breakdown.fees.netto;
                  const marginPct = breakdown.revenue.netto > 0 ? (profit / breakdown.revenue.netto) * 100 : 0;
                  return (
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-slate-900">Marża %:</span>
                      <span className={`text-xl font-bold ${marginPct >= 20 ? 'text-green-600' : marginPct >= 0 ? 'text-yellow-600' : 'text-red-600'}`}>
                        {marginPct.toFixed(1)}%
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><h3 className="font-semibold">Historia opłat</h3></CardHeader>
        <DataTable
          columns={billingColumns}
          data={billing}
          emptyMessage="Brak opłat dla tej oferty"
        />
      </Card>
    </div>
  );
}
