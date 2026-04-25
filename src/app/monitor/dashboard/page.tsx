'use client';

import { useEffect, useState, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { PeriodSelector, usePeriodRange, type PeriodKey } from '@/components/ui/PeriodSelector';
import { formatCurrency, formatPercent, formatNumber } from '@/lib/utils';
import {
  ShoppingBag,
  DollarSign,
  Receipt,
  TrendingUp,
  Truck,
  Megaphone,
  Star,
  ShoppingCart,
  Wallet,
  Package,
  TrendingDown,
  ChevronDown,
  ChevronUp,
  Tag,
  Copy,
  CheckCircle,
  StopCircle,
  Zap,
  ExternalLink,
} from 'lucide-react';
import { InfoTooltip } from '@/components/ui/Tooltip';
import { ACOS, BE, CR } from '@/components/ui/Acronym';
import Link from 'next/link';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

interface DashboardData {
  kpi: {
    activeOffers: number;
    totalOrders: number;
    totalQuantity: number;
    revenue: number;
    fees: number;
    avgMargin: number;
    avgMarginNetto: number;
    commission: number;
    shipping: number;
    ads: number;
    promo: number;
    purchaseCost: number;
    profit: number;
    revenueNetto: number;
    purchaseCostNetto: number;
    profitNetto: number;
    revenueChange: number;
    profitChange: number;
    marginChange: number;
    marginNettoChange: number;
    prevRevenue: number;
    prevProfit: number;
    prevAvgMargin: number;
  };
  topOffers: Array<{
    offerId: string;
    revenue: number;
    fees: number;
    margin: number;
    marginPct: number;
    offer: { name: string; price: number; status: string };
  }>;
  problems: Array<{
    type: string;
    count: number;
    items: Array<{
      id: number;
      offerId: string;
      offerName: string;
      title: string;
      description: string;
      severity: string;
      status: string;
      value: number | null;
      detectedAt: string;
      lastCheckedAt: string;
    }>;
  }>;
  revenueByDay: Array<{ date: string; revenue: number; fees: number }>;
}

interface MonthlyTrend {
  month: string;
  monthKey: string;
  periodStart: string;
  periodEnd: string;
  revenue: number;
  margin: number;
  marginPct: number;
  fees: number;
  purchaseCost: number;
  offersCount: number;
}

interface AdsMetrics {
  revenue: number;
  cost: number;
  margin: number;
  marginPct: number;
  quantity: number;
  clicks: number;
  impressions: number;
  acos: number;
  roas: number;
  profitAfterAds: number;
  marginAfterAds: number;
  breakEvenAcos: number;
  conversionRate: number;
}

interface AdsRecommendation {
  offerId: string;
  offerName: string;
  action: 'DISABLE' | 'REDUCE' | 'MAINTAIN' | 'SCALE' | 'TEST';
  reason: string;
  recommendation: string;
  metrics: AdsMetrics;
}

interface AdsRecommendationsData {
  disable: AdsRecommendation[];
  reduce: AdsRecommendation[];
  maintain: AdsRecommendation[];
  scale: AdsRecommendation[];
  test: AdsRecommendation[];
  summary: {
    totalDisable: number;
    totalReduce: number;
    totalMaintain: number;
    totalScale: number;
    totalTest: number;
    potentialSavings: number;
    potentialReduceSavings: number;
    scaleOpportunity: number;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getApiErrorMessage(payload: unknown, fallback: string): string {
  if (!isRecord(payload)) return fallback;
  if (typeof payload.error === 'string' && payload.error.trim().length > 0) {
    return payload.error;
  }
  if (typeof payload.message === 'string' && payload.message.trim().length > 0) {
    return payload.message;
  }
  return fallback;
}

function isDashboardData(payload: unknown): payload is DashboardData {
  if (!isRecord(payload)) return false;
  if (!isRecord(payload.kpi)) return false;
  return (
    typeof payload.kpi.activeOffers === 'number' &&
    Array.isArray(payload.topOffers) &&
    Array.isArray(payload.problems) &&
    Array.isArray(payload.revenueByDay)
  );
}

function isTrendsResponse(payload: unknown): payload is { months: MonthlyTrend[] } {
  return isRecord(payload) && Array.isArray(payload.months);
}

function isAdsRecommendationsData(payload: unknown): payload is AdsRecommendationsData {
  if (!isRecord(payload)) return false;
  if (!Array.isArray(payload.disable) || !Array.isArray(payload.reduce) || !Array.isArray(payload.maintain)) {
    return false;
  }
  if (!Array.isArray(payload.scale) || !Array.isArray(payload.test) || !isRecord(payload.summary)) {
    return false;
  }
  return (
    typeof payload.summary.totalDisable === 'number' &&
    typeof payload.summary.totalReduce === 'number' &&
    typeof payload.summary.totalMaintain === 'number' &&
    typeof payload.summary.totalScale === 'number' &&
    typeof payload.summary.totalTest === 'number' &&
    typeof payload.summary.potentialSavings === 'number' &&
    typeof payload.summary.potentialReduceSavings === 'number' &&
    typeof payload.summary.scaleOpportunity === 'number'
  );
}

function KpiCard({
  title,
  value,
  icon: Icon,
  color,
  tooltip,
  change,
}: {
  title: string;
  value: string;
  icon: React.ElementType;
  color: string;
  tooltip?: string;
  change?: { value: number; label: string };
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4">
        <div className={`p-3 rounded-lg ${color}`}>
          <Icon className="w-6 h-6 text-white" />
        </div>
        <div className="flex-1">
          <p className="text-sm text-slate-500 flex items-center gap-1">
            {title}
            {tooltip && <InfoTooltip text={tooltip} />}
          </p>
          <p className="text-2xl font-bold text-slate-900">{value}</p>
          {change && (
            <div className="flex items-center gap-1 mt-1">
              {change.value >= 0 ? (
                <TrendingUp className="w-4 h-4 text-green-600" />
              ) : (
                <TrendingDown className="w-4 h-4 text-red-600" />
              )}
              <span className={`text-sm font-medium ${change.value >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {change.value >= 0 ? '+' : ''}{change.value.toFixed(1)}% {change.label}
              </span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [trends, setTrends] = useState<MonthlyTrend[]>([]);
  const [adsRecs, setAdsRecs] = useState<AdsRecommendationsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [trendsLoading, setTrendsLoading] = useState(true);
  const [adsRecsLoading, setAdsRecsLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [trendsError, setTrendsError] = useState<string | null>(null);
  const [adsRecsError, setAdsRecsError] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodKey>('this_month');
const [expandedAdsDisable, setExpandedAdsDisable] = useState(false);
  const [expandedAdsReduce, setExpandedAdsReduce] = useState(false);
  const [expandedAdsMaintain, setExpandedAdsMaintain] = useState(false);
  const [expandedAdsScale, setExpandedAdsScale] = useState(false);
  const [expandedAdsTest, setExpandedAdsTest] = useState(false);
  const [copiedType, setCopiedType] = useState<'disable' | 'reduce' | 'maintain' | 'scale' | 'test' | null>(null);
  const range = usePeriodRange(period);

  const loadData = useCallback(async () => {
    setLoading(true);
    setDashboardError(null);

    try {
      const response = await fetch(`/api/dashboard?start=${range.start}&end=${range.end}`);
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok || !isDashboardData(payload)) {
        setData(null);
        setDashboardError(
          getApiErrorMessage(
            payload,
            `Nie udało się załadować dashboardu (HTTP ${response.status}).`
          )
        );
        return;
      }

      setData(payload);
    } catch (error) {
      setData(null);
      setDashboardError(error instanceof Error ? error.message : 'Nie udało się załadować dashboardu.');
    } finally {
      setLoading(false);
    }
  }, [range.start, range.end]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Load monthly trends (independent of period)
  useEffect(() => {
    let cancelled = false;

    const loadTrends = async () => {
      setTrendsLoading(true);
      setTrendsError(null);

      try {
        const response = await fetch('/api/dashboard/trends');
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          if (!cancelled) {
            setTrends([]);
            setTrendsError(
              getApiErrorMessage(
                payload,
                `Nie udało się załadować trendów (HTTP ${response.status}).`
              )
            );
          }
          return;
        }

        if (!isTrendsResponse(payload)) {
          if (!cancelled) {
            setTrends([]);
            setTrendsError('Nieprawidłowa odpowiedź API trendów.');
          }
          return;
        }

        if (!cancelled) {
          setTrends(payload.months);
        }
      } catch (error) {
        if (!cancelled) {
          setTrends([]);
          setTrendsError(error instanceof Error ? error.message : 'Nie udało się załadować trendów.');
        }
      } finally {
        if (!cancelled) {
          setTrendsLoading(false);
        }
      }
    };

    void loadTrends();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load ads recommendations
  useEffect(() => {
    let cancelled = false;

    const loadAdsRecommendations = async () => {
      setAdsRecsLoading(true);
      setAdsRecsError(null);

      try {
        const response = await fetch(`/api/ads/recommendations?start=${range.start}&end=${range.end}`);
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok || !isAdsRecommendationsData(payload)) {
          if (!cancelled) {
            setAdsRecs(null);
            setAdsRecsError(
              getApiErrorMessage(
                payload,
                `Nie udało się załadować sugestii reklam (HTTP ${response.status}).`
              )
            );
          }
          return;
        }

        if (!cancelled) {
          setAdsRecs(payload);
        }
      } catch (error) {
        if (!cancelled) {
          setAdsRecs(null);
          setAdsRecsError(error instanceof Error ? error.message : 'Nie udało się załadować sugestii reklam.');
        }
      } finally {
        if (!cancelled) {
          setAdsRecsLoading(false);
        }
      }
    };

    void loadAdsRecommendations();

    return () => {
      cancelled = true;
    };
  }, [range.start, range.end]);

  // Copy to clipboard function
  const copyToClipboard = (recommendations: AdsRecommendation[], type: 'disable' | 'reduce' | 'maintain' | 'scale' | 'test') => {
    const headers = {
      disable: '🔴 WYŁĄCZ NATYCHMIAST - Expert Model',
      reduce: '🟡 OGRANICZ BUDŻET - Expert Model',
      maintain: '🔵 UTRZYMAJ - Expert Model',
      scale: '🟢 SKALUJ - Expert Model',
      test: '⚪ TESTUJ - Expert Model',
    };
    const header = headers[type];

    const lines = [
      header,
      '='.repeat(80),
      '',
      ...recommendations.map((rec, i) => {
        const m = rec.metrics;
        return [
          `${i + 1}. ${rec.offerName}`,
          `   ID: ${rec.offerId}`,
          `   Link: https://allegro.pl/oferta/${rec.offerId}`,
          `   `,
          `   📊 METRYKI:`,
          `   • ACOS: ${(m.acos * 100).toFixed(1)}% (Break-Even: ${(m.breakEvenAcos * 100).toFixed(1)}%)`,
          `   • Zysk po Ads: ${formatCurrency(m.profitAfterAds)}`,
          `   • Marża po Ads: ${m.marginAfterAds.toFixed(1)}%`,
          `   • CR: ${m.conversionRate.toFixed(2)}% (${m.quantity} szt / ${m.clicks} kliknięć)`,
          `   • Koszt: ${formatCurrency(m.cost)} | Przychód: ${formatCurrency(m.revenue)}`,
          `   `,
          `   🎯 DIAGNOZA: ${rec.reason}`,
          `   💡 AKCJA: ${rec.recommendation}`,
          '',
        ].join('\n');
      }),
      type === 'disable'
        ? `💰 Potencjalne oszczędności: ${formatCurrency(adsRecs?.summary.potentialSavings || 0)}/miesiąc`
        : type === 'reduce'
        ? `💰 Potencjalne oszczędności (50%): ${formatCurrency(adsRecs?.summary.potentialReduceSavings || 0)}/miesiąc`
        : type === 'scale'
        ? `🚀 Potencjał zysku: ${formatCurrency(adsRecs?.summary.scaleOpportunity || 0)}/miesiąc`
        : `📊 Liczba ofert w kategorii: ${recommendations.length}`,
      '',
      `Wygenerowano: ${new Date().toLocaleString('pl-PL')}`,
      `Model: Expert ACOS/ROAS Decision Tree`,
    ];

    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    });
  };

  return (
    <div>
      <Header title="Dashboard" />

      <PeriodSelector value={period} onChange={setPeriod} />

      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner className="w-8 h-8" />
        </div>
      ) : dashboardError ? (
        <p className="text-red-600">Nie udało się załadować dashboardu: {dashboardError}</p>
      ) : !data ? (
        <p className="text-slate-500">Nie udało się załadować dashboardu.</p>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            <KpiCard
              title="Aktywne oferty"
              value={formatNumber(data.kpi.activeOffers)}
              icon={ShoppingBag}
              color="bg-blue-500"
            />
            <KpiCard
              title={`Przychód brutto (${range.label.toLowerCase()})`}
              value={formatCurrency(data.kpi.revenue)}
              icon={DollarSign}
              color="bg-green-500"
              tooltip="Przychód brutto = suma wartości zamówień z dostawą (z VAT). To samo co pokazuje Allegro w panelu sprzedawcy."
              change={{ value: data.kpi.revenueChange, label: 'vs poprzedni okres' }}
            />
            <KpiCard
              title="Koszt zakupu"
              value={formatCurrency(data.kpi.purchaseCost)}
              icon={ShoppingCart}
              color="bg-orange-600"
            />
            <KpiCard
              title="Sprzedane sztuki"
              value={formatNumber(data.kpi.totalQuantity)}
              icon={Package}
              color="bg-cyan-500"
            />
            <KpiCard
              title="Opłaty Allegro"
              value={formatCurrency(data.kpi.fees)}
              icon={Receipt}
              color="bg-red-500"
            />
            <KpiCard
              title="Zysk netto (marża netto)"
              value={formatCurrency(data.kpi.profit)}
              icon={Wallet}
              color={data.kpi.profit >= 0 ? 'bg-emerald-600' : 'bg-red-600'}
              tooltip="Zysk = przychód − koszt zakupu brutto − opłaty Allegro (prowizje + dostawa + reklamy + promowanie)"
              change={{ value: data.kpi.profitChange, label: 'vs poprzedni okres' }}
            />
            <KpiCard
              title="Marża % (brutto)"
              value={formatPercent(data.kpi.avgMargin)}
              icon={TrendingUp}
              color="bg-purple-500"
              tooltip="Marża BRUTTO (operacyjna) = (przychód brutto − koszt zakupu brutto − opłaty) ÷ przychód brutto × 100%"
              change={{ value: data.kpi.marginChange, label: 'p.p. vs poprzedni okres' }}
            />
            <KpiCard
              title="Marża % (netto)"
              value={formatPercent(data.kpi.avgMarginNetto)}
              icon={TrendingDown}
              color="bg-indigo-500"
              tooltip="Marża NETTO (księgowa) = (przychód netto − koszt zakupu netto − opłaty) ÷ przychód netto × 100%. Pokazuje rzeczywistą rentowność bez VAT."
              change={{ value: data.kpi.marginNettoChange, label: 'p.p. vs poprzedni okres' }}
            />
          </div>

          {/* Fee breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <KpiCard
              title="Prowizje"
              value={formatCurrency(data.kpi.commission)}
              icon={Receipt}
              color="bg-orange-500"
            />
            <KpiCard
              title="Dostawa"
              value={formatCurrency(data.kpi.shipping)}
              icon={Truck}
              color="bg-amber-500"
            />
            <KpiCard
              title="Reklamy Ads"
              value={formatCurrency(data.kpi.ads)}
              icon={Megaphone}
              color="bg-pink-500"
            />
            <KpiCard
              title="Promowanie"
              value={formatCurrency(data.kpi.promo)}
              icon={Star}
              color="bg-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            {/* Revenue chart */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <h3 className="font-semibold">Przychody ({range.label.toLowerCase()})</h3>
              </CardHeader>
              <CardContent>
                {data.revenueByDay.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={data.revenueByDay}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        formatter={(value: any) => formatCurrency(Number(value))}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#3b82f6"
                        fill="#93c5fd"
                        name="Przychód"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-sm text-slate-400 py-8 text-center">
                    Brak danych. Zsynchronizuj zamówienia.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Top offers */}
            <Card>
              <CardHeader>
                <h3 className="font-semibold">Top 10 ofert (przychód)</h3>
              </CardHeader>
              <CardContent>
                {data.topOffers.length > 0 ? (
                  <div className="space-y-3">
                    {data.topOffers.map((item, i) => (
                      <div key={item.offerId} className="flex items-start gap-2">
                        <span className="text-xs font-bold text-slate-400 mt-0.5 w-5">
                          {i + 1}.
                        </span>
                        <div className="flex-1 min-w-0">
                          <Link
                            href={`/monitor/offers/${item.offerId}`}
                            className="text-sm text-blue-600 hover:underline line-clamp-1"
                          >
                            {item.offer.name}
                          </Link>
                          <div className="flex gap-3 text-xs text-slate-500 mt-0.5">
                            <span>{formatCurrency(item.revenue)}</span>
                            <span className={item.marginPct >= 20 ? 'text-green-600' : 'text-red-600'}>
                              {item.marginPct.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">Brak danych marży</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Monthly Trends */}
          <Card>
            <CardHeader>
              <h3 className="font-semibold">Trendy miesiąc do miesiąca</h3>
            </CardHeader>
            <CardContent>
              {trendsLoading ? (
                <div className="flex justify-center py-8">
                  <Spinner className="w-6 h-6" />
                </div>
              ) : trendsError ? (
                <p className="text-sm text-red-600 py-8 text-center">
                  Nie udało się załadować trendów: {trendsError}
                </p>
              ) : trends.length > 0 ? (
                <div className="space-y-6">
                  {/* Chart */}
                  <AreaChart
                    width={800}
                    height={300}
                    data={trends}
                    margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorMargin" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.1} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      tickLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 12 }}
                      tickLine={{ stroke: '#cbd5e1' }}
                      tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'white',
                        border: '1px solid #e2e8f0',
                        borderRadius: '6px',
                      }}
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      formatter={(value: any, name: any) => {
                        if (name === 'revenue') return [formatCurrency(value), 'Przychód'];
                        if (name === 'margin') return [formatCurrency(value), 'Marża'];
                        return [value, name];
                      }}
                    />
                    <Legend
                      wrapperStyle={{ paddingTop: '20px' }}
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      formatter={(value: any) => {
                        if (value === 'revenue') return 'Przychód';
                        if (value === 'margin') return 'Marża';
                        return value;
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorRevenue)"
                    />
                    <Area
                      type="monotone"
                      dataKey="margin"
                      stroke="#10b981"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorMargin)"
                    />
                  </AreaChart>

                  {/* Monthly table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200">
                          <th className="text-left py-2 px-4 font-medium text-slate-600">Miesiąc</th>
                          <th className="text-right py-2 px-4 font-medium text-slate-600">Przychód brutto</th>
                          <th className="text-right py-2 px-4 font-medium text-slate-600">Marża</th>
                          <th className="text-right py-2 px-4 font-medium text-slate-600">Marża %</th>
                          <th className="text-right py-2 px-4 font-medium text-slate-600">Opłaty</th>
                          <th className="text-right py-2 px-4 font-medium text-slate-600">Oferty</th>
                        </tr>
                      </thead>
                      <tbody>
                        {trends.map((trend, index) => {
                          const prevTrend = index > 0 ? trends[index - 1] : null;
                          const revenueChange = prevTrend
                            ? ((trend.revenue - prevTrend.revenue) / prevTrend.revenue) * 100
                            : 0;
                          const marginChange = prevTrend
                            ? trend.marginPct - prevTrend.marginPct
                            : 0;

                          return (
                            <tr key={trend.monthKey} className="border-b border-slate-100 hover:bg-slate-50">
                              <td className="py-2 px-4 font-medium capitalize">{trend.month}</td>
                              <td className="py-2 px-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <span>{formatCurrency(trend.revenue)}</span>
                                  {prevTrend && (
                                    <span
                                      className={`text-xs ${
                                        revenueChange > 0 ? 'text-green-600' : 'text-red-600'
                                      }`}
                                    >
                                      {revenueChange > 0 ? '+' : ''}
                                      {revenueChange.toFixed(1)}%
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-4 text-right">{formatCurrency(trend.margin)}</td>
                              <td className="py-2 px-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <span
                                    className={
                                      trend.marginPct >= 20
                                        ? 'text-green-600 font-medium'
                                        : trend.marginPct < 10
                                        ? 'text-red-600 font-medium'
                                        : ''
                                    }
                                  >
                                    {trend.marginPct.toFixed(1)}%
                                  </span>
                                  {prevTrend && (
                                    <span
                                      className={`text-xs ${
                                        marginChange > 0 ? 'text-green-600' : 'text-red-600'
                                      }`}
                                    >
                                      {marginChange > 0 ? '+' : ''}
                                      {marginChange.toFixed(1)}pp
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-4 text-right">{formatCurrency(trend.fees)}</td>
                              <td className="py-2 px-4 text-right">{trend.offersCount}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-400 text-center py-8">Brak danych historycznych</p>
              )}
            </CardContent>
          </Card>

          {/* Sugestie reklam (Ads Recommendations) */}
          <h2 className="text-xl font-bold text-slate-900 mb-4 mt-8">📊 Sugestie reklam</h2>
          {adsRecsLoading ? (
            <Card>
              <CardContent className="py-8">
                <div className="flex justify-center">
                  <Spinner className="w-6 h-6" />
                </div>
              </CardContent>
            </Card>
          ) : adsRecsError ? (
            <Card>
              <CardContent className="py-6 text-sm text-red-600">
                Nie udało się załadować sugestii reklam: {adsRecsError}
              </CardContent>
            </Card>
          ) : adsRecs && (adsRecs.disable.length > 0 || adsRecs.reduce.length > 0 || adsRecs.maintain.length > 0 || adsRecs.scale.length > 0 || adsRecs.test.length > 0) ? (
            <div className="space-y-6">
              {/* DISABLE Section */}
              {adsRecs.disable.length > 0 && (
                <Card>
                  <button
                    onClick={() => setExpandedAdsDisable(!expandedAdsDisable)}
                    className="w-full text-left border-l-4 border-red-500 bg-red-50 p-4 hover:bg-opacity-70 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <StopCircle className="w-5 h-5 text-red-600" />
                        <h3 className="text-base font-semibold text-slate-900">
                          🔴 WYŁĄCZ ({adsRecs.disable.length})
                        </h3>
                      </div>
                      {expandedAdsDisable ? (
                        <ChevronUp className="w-5 h-5 text-slate-500" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-slate-500" />
                      )}
                    </div>
                    <p className="text-sm text-slate-600 mt-2 ml-8">
                      Ujemna marża + brak sprzedaży. Oszczędności:{' '}
                      <span className="font-bold text-green-600">
                        {formatCurrency(adsRecs.summary.potentialSavings)}/mies
                      </span>
                    </p>
                  </button>
                  {expandedAdsDisable && (
                    <CardContent className="pt-4">
                      <div className="mb-4 flex justify-end">
                        <button
                          onClick={() => copyToClipboard(adsRecs.disable, 'disable')}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors font-medium"
                        >
                          {copiedType === 'disable' ? (
                            <>
                              <CheckCircle className="w-4 h-4" />
                              Skopiowano!
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              Kopiuj listę
                            </>
                          )}
                        </button>
                      </div>
                    <div className="space-y-3">
                      {adsRecs.disable.map((rec) => (
                        <div
                          key={rec.offerId}
                          className="border-l-4 border-red-500 bg-red-50 p-4 rounded"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <Link
                                href={`/monitor/offers/${rec.offerId}`}
                                className="text-sm font-medium text-slate-900 hover:text-blue-600 hover:underline block mb-1"
                              >
                                {rec.offerName}
                              </Link>
                              <p className="text-sm text-red-700 font-semibold mb-2">{rec.reason}</p>
                              <p className="text-xs text-blue-700 mb-3 bg-blue-50 p-2 rounded">{rec.recommendation}</p>
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <span><ACOS />: <span className="font-bold text-red-600">{(rec.metrics.acos * 100).toFixed(1)}%</span></span>
                                <span><BE />: {(rec.metrics.breakEvenAcos * 100).toFixed(1)}%</span>
                                <span>Zysk: <span className="font-bold">{formatCurrency(rec.metrics.profitAfterAds)}</span></span>
                                {rec.metrics.revenue > 0 ? (
                                  <span><CR />: {rec.metrics.conversionRate.toFixed(2)}%</span>
                                ) : (
                                  <span className="text-slate-400"><CR />: n/a (brak sprzedaży z Ads)</span>
                                )}
                                <span>Koszt: {formatCurrency(rec.metrics.cost)}</span>
                                <span>Kliknięcia: {rec.metrics.clicks}</span>
                                {rec.metrics.revenue === 0 && rec.metrics.quantity > 0 && (
                                  <span className="col-span-2 text-slate-500 italic">
                                    ⚠️ Oferta sprzedała {rec.metrics.quantity} szt (organic), ale 0 zł z Ads
                                  </span>
                                )}
                              </div>
                            </div>
                            <a
                              href={`https://allegro.pl/oferta/${rec.offerId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-orange-600 hover:text-orange-700"
                              title="Otwórz na Allegro"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                    </CardContent>
                  )}
                </Card>
              )}

              {/* REDUCE Section */}
              {adsRecs.reduce.length > 0 && (
                <Card>
                  <button
                    onClick={() => setExpandedAdsReduce(!expandedAdsReduce)}
                    className="w-full text-left border-l-4 border-orange-500 bg-orange-50 p-4 hover:bg-opacity-70 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <TrendingDown className="w-5 h-5 text-orange-600" />
                        <h3 className="text-base font-semibold text-slate-900">
                          🟡 OGRANICZ ({adsRecs.reduce.length})
                        </h3>
                      </div>
                      {expandedAdsReduce ? (
                        <ChevronUp className="w-5 h-5 text-slate-500" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-slate-500" />
                      )}
                    </div>
                    <p className="text-sm text-slate-600 mt-2 ml-8">
                      Zarabia za mało / ACOS blisko BE. Oszczędności:{' '}
                      <span className="font-bold text-green-600">
                        {formatCurrency(adsRecs.summary.potentialReduceSavings)}/mies
                      </span>
                    </p>
                  </button>
                  {expandedAdsReduce && (
                    <CardContent className="pt-4">
                      <div className="mb-4 flex justify-end">
                        <button
                          onClick={() => copyToClipboard(adsRecs.reduce, 'reduce')}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition-colors font-medium"
                        >
                          {copiedType === 'reduce' ? (
                            <>
                              <CheckCircle className="w-4 h-4" />
                              Skopiowano!
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              Kopiuj listę
                            </>
                          )}
                        </button>
                      </div>
                    <div className="space-y-3">
                      {adsRecs.reduce.map((rec) => (
                        <div
                          key={rec.offerId}
                          className="border-l-4 border-yellow-500 bg-yellow-50 p-4 rounded"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <Link
                                href={`/monitor/offers/${rec.offerId}`}
                                className="text-sm font-medium text-slate-900 hover:text-blue-600 hover:underline block mb-1"
                              >
                                {rec.offerName}
                              </Link>
                              <p className="text-sm text-orange-700 font-semibold mb-2">{rec.reason}</p>
                              <p className="text-xs text-blue-700 mb-3 bg-blue-50 p-2 rounded">{rec.recommendation}</p>
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <span><ACOS />: <span className="font-bold text-orange-600">{(rec.metrics.acos * 100).toFixed(1)}%</span></span>
                                <span><BE />: {(rec.metrics.breakEvenAcos * 100).toFixed(1)}%</span>
                                <span>Marża po Ads: <span className="font-bold">{rec.metrics.marginAfterAds.toFixed(1)}%</span></span>
                                {rec.metrics.revenue > 0 ? (
                                  <span><CR />: {rec.metrics.conversionRate.toFixed(2)}%</span>
                                ) : (
                                  <span className="text-slate-400"><CR />: n/a</span>
                                )}
                                <span>Zysk: {formatCurrency(rec.metrics.profitAfterAds)}</span>
                                <span>Koszt: {formatCurrency(rec.metrics.cost)}</span>
                              </div>
                            </div>
                            <a
                              href={`https://allegro.pl/oferta/${rec.offerId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-orange-600 hover:text-orange-700"
                              title="Otwórz na Allegro"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                    </CardContent>
                  )}
                </Card>
              )}

              {/* MAINTAIN Section */}
              {adsRecs.maintain.length > 0 && (
                <Card>
                  <button
                    onClick={() => setExpandedAdsMaintain(!expandedAdsMaintain)}
                    className="w-full text-left border-l-4 border-blue-500 bg-blue-50 p-4 hover:bg-opacity-70 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Tag className="w-5 h-5 text-blue-600" />
                        <h3 className="text-base font-semibold text-slate-900">
                          🔵 UTRZYMAJ ({adsRecs.maintain.length})
                        </h3>
                      </div>
                      {expandedAdsMaintain ? (
                        <ChevronUp className="w-5 h-5 text-slate-500" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-slate-500" />
                      )}
                    </div>
                    <p className="text-sm text-slate-600 mt-2 ml-8">
                      Zdrowo, ale nie rakieta - bez zmian
                    </p>
                  </button>
                  {expandedAdsMaintain && (
                    <CardContent className="pt-4">
                      <div className="mb-4 flex justify-end">
                        <button
                          onClick={() => copyToClipboard(adsRecs.maintain, 'maintain')}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors font-medium"
                        >
                          {copiedType === 'maintain' ? (
                            <>
                              <CheckCircle className="w-4 h-4" />
                              Skopiowano!
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              Kopiuj listę
                            </>
                          )}
                        </button>
                      </div>
                    <div className="space-y-3">
                      {adsRecs.maintain.map((rec) => (
                        <div
                          key={rec.offerId}
                          className="border-l-4 border-blue-500 bg-blue-50 p-4 rounded"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <Link
                                href={`/monitor/offers/${rec.offerId}`}
                                className="text-sm font-medium text-slate-900 hover:text-blue-600 hover:underline block mb-1"
                              >
                                {rec.offerName}
                              </Link>
                              <p className="text-sm text-blue-700 font-semibold mb-2">{rec.reason}</p>
                              <p className="text-xs text-blue-700 mb-3 bg-blue-100 p-2 rounded">{rec.recommendation}</p>
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <span><ACOS />: <span className="font-bold text-blue-600">{(rec.metrics.acos * 100).toFixed(1)}%</span></span>
                                <span><BE />: {(rec.metrics.breakEvenAcos * 100).toFixed(1)}%</span>
                                <span>Zysk: <span className="font-bold text-green-600">{formatCurrency(rec.metrics.profitAfterAds)}</span></span>
                                {rec.metrics.revenue > 0 ? (
                                  <span><CR />: {rec.metrics.conversionRate.toFixed(2)}%</span>
                                ) : (
                                  <span className="text-slate-400"><CR />: n/a</span>
                                )}
                                <span>Marża po Ads: {rec.metrics.marginAfterAds.toFixed(1)}%</span>
                                <span>{rec.metrics.quantity} szt / {rec.metrics.clicks} klik</span>
                              </div>
                            </div>
                            <a
                              href={`https://allegro.pl/oferta/${rec.offerId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-orange-600 hover:text-orange-700"
                              title="Otwórz na Allegro"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                    </CardContent>
                  )}
                </Card>
              )}

              {/* SCALE Section */}
              {adsRecs.scale.length > 0 && (
                <Card>
                  <button
                    onClick={() => setExpandedAdsScale(!expandedAdsScale)}
                    className="w-full text-left border-l-4 border-green-500 bg-green-50 p-4 hover:bg-opacity-70 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Zap className="w-5 h-5 text-green-600" />
                        <h3 className="text-base font-semibold text-slate-900">
                          🟢 SKALUJ ({adsRecs.scale.length})
                        </h3>
                      </div>
                      {expandedAdsScale ? (
                        <ChevronUp className="w-5 h-5 text-slate-500" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-slate-500" />
                      )}
                    </div>
                    <p className="text-sm text-slate-600 mt-2 ml-8">
                      Rakiety! 🚀 ACOS {'<'} 50% marży. Potencjał:{' '}
                      <span className="font-bold text-green-600">
                        {formatCurrency(adsRecs.summary.scaleOpportunity)}/mies
                      </span>
                    </p>
                  </button>
                  {expandedAdsScale && (
                    <CardContent className="pt-4">
                      <div className="mb-4 flex justify-end">
                        <button
                          onClick={() => copyToClipboard(adsRecs.scale, 'scale')}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors font-medium"
                        >
                          {copiedType === 'scale' ? (
                            <>
                              <CheckCircle className="w-4 h-4" />
                              Skopiowano!
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              Kopiuj listę
                            </>
                          )}
                        </button>
                      </div>
                    <div className="space-y-3">
                      {adsRecs.scale.map((rec) => (
                        <div
                          key={rec.offerId}
                          className="border-l-4 border-green-500 bg-green-50 p-4 rounded"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <Link
                                href={`/monitor/offers/${rec.offerId}`}
                                className="text-sm font-medium text-slate-900 hover:text-blue-600 hover:underline block mb-1"
                              >
                                {rec.offerName}
                              </Link>
                              <p className="text-sm text-green-700 font-semibold mb-2">{rec.reason}</p>
                              <p className="text-xs text-green-700 mb-3 bg-green-100 p-2 rounded font-medium">
                                {rec.recommendation}
                              </p>
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <span>
                                  <ACOS />:{' '}
                                  <span className="font-bold text-green-600">
                                    {(rec.metrics.acos * 100).toFixed(1)}%
                                  </span>
                                </span>
                                <span><BE />: {(rec.metrics.breakEvenAcos * 100).toFixed(1)}%</span>
                                <span>
                                  Zysk po Ads:{' '}
                                  <span className="font-bold text-green-600">
                                    {formatCurrency(rec.metrics.profitAfterAds)}
                                  </span>
                                </span>
                                {rec.metrics.revenue > 0 ? (
                                  <span><CR />: {rec.metrics.conversionRate.toFixed(2)}%</span>
                                ) : (
                                  <span className="text-slate-400"><CR />: n/a</span>
                                )}
                                <span>Koszt: {formatCurrency(rec.metrics.cost)}</span>
                                <span>Kliknięcia: {rec.metrics.clicks}</span>
                                <span>Sprzedano: {rec.metrics.quantity} szt</span>
                                <span>Przychód: {formatCurrency(rec.metrics.revenue)}</span>
                              </div>
                            </div>
                            <a
                              href={`https://allegro.pl/oferta/${rec.offerId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-orange-600 hover:text-orange-700"
                              title="Otwórz na Allegro"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                    </CardContent>
                  )}
                </Card>
              )}

              {/* TEST - Za mało danych */}
              {adsRecs.test.length > 0 && (
                <Card>
                  <CardContent className="p-0">
                    <div>
                      <button
                        onClick={() => setExpandedAdsTest(!expandedAdsTest)}
                        className="w-full text-left p-4 border-l-4 border-slate-400 bg-slate-50 hover:bg-slate-100 transition-colors"
                      >
                        <h3 className="text-base font-semibold text-slate-900 mb-1">
                          ⚪ TESTUJ ({adsRecs.test.length})
                        </h3>
                        <p className="text-sm text-slate-600">
                          Za mało danych - zbieraj min. 30 kliknięć
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              copyToClipboard(adsRecs.test, 'test');
                            }}
                            className="text-xs bg-slate-200 hover:bg-slate-300 px-3 py-1 rounded flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            Kopiuj
                          </button>
                          {expandedAdsTest ? (
                            <ChevronUp className="w-4 h-4 text-slate-600" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-600" />
                          )}
                        </div>
                      </button>
                    </div>
                    {expandedAdsTest && (
                      <div className="space-y-3 p-4 pt-0">
                        {adsRecs.test.map((rec) => (
                          <div
                            key={rec.offerId}
                            className="border-l-4 border-slate-400 bg-slate-50 p-4 rounded"
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex-1">
                                <Link
                                  href={`/monitor/offers/${rec.offerId}`}
                                  className="text-sm font-medium text-slate-900 hover:text-blue-600 hover:underline block mb-1"
                                >
                                  {rec.offerName}
                                </Link>
                                <p className="text-sm text-slate-700 font-semibold mb-2">{rec.reason}</p>
                                <p className="text-xs text-slate-600 mb-3 bg-slate-100 p-2 rounded">
                                  {rec.recommendation}
                                </p>
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                  <span>Koszt: {formatCurrency(rec.metrics.cost)}</span>
                                  <span>Kliknięcia: {rec.metrics.clicks}</span>
                                  <span>Wyświetlenia: {rec.metrics.impressions}</span>
                                  <span>Sprzedaż: {formatCurrency(rec.metrics.revenue)}</span>
                                  {rec.metrics.revenue > 0 ? (
                                    <>
                                      <span>Sprzedano: {rec.metrics.quantity} szt</span>
                                      <span><CR />: {rec.metrics.conversionRate.toFixed(2)}%</span>
                                    </>
                                  ) : (
                                    rec.metrics.quantity > 0 && (
                                      <>
                                        <span>Sprzedano: {rec.metrics.quantity} szt (organic)</span>
                                        <span className="text-slate-400"><CR />: n/a</span>
                                      </>
                                    )
                                  )}
                                </div>
                              </div>
                              <a
                                href={`https://allegro.pl/oferta/${rec.offerId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-orange-600 hover:text-orange-700"
                                title="Otwórz na Allegro"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          ) : (
            <Card>
              <CardContent className="py-6 text-sm text-slate-500">
                Brak sugestii reklam dla wybranego okresu.
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
