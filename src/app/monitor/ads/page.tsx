'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { formatCurrency, formatNumber } from '@/lib/utils';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface AdAnalysis {
  offerName: string;
  offerId: string | null;
  totalClicks: number;
  totalImpressions: number;
  totalCost: number;
  totalSales: number;
  avgRoas: number;
  margin: number | null;
  marginPct: number | null;
}

interface AdsData {
  analysis: AdAnalysis[];
  burningBudget: AdAnalysis[];
  pushHarder: AdAnalysis[];
  dateRange: { start: string; end: string } | null;
}

function toInputDate(iso: string) {
  return iso.slice(0, 10);
}

export default function AdsPage() {
  const [data, setData] = useState<AdsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [pendingStart, setPendingStart] = useState('');
  const [pendingEnd, setPendingEnd] = useState('');

  useEffect(() => {
    // First fetch last upload to get default date range
    fetch('/api/ad-reports/last-upload')
      .then((r) => r.json())
      .then((lastUpload) => {
        if (lastUpload?.startDate && lastUpload?.endDate) {
          const s = toInputDate(lastUpload.startDate);
          const e = toInputDate(lastUpload.endDate);
          setStartDate(s);
          setEndDate(e);
          setPendingStart(s);
          setPendingEnd(e);
          return fetch(`/api/ads?start=${s}&end=${e}`);
        }
        return fetch('/api/ads');
      })
      .then((r) => (r instanceof Response ? r.json() : r))
      .then((d) => { if (d && d.analysis) setData(d); })
      .finally(() => setLoading(false));
  }, []);

  function applyDateFilter() {
    if (!pendingStart || !pendingEnd) return;
    setLoading(true);
    setStartDate(pendingStart);
    setEndDate(pendingEnd);
    fetch(`/api/ads?start=${pendingStart}&end=${pendingEnd}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  if (!data || data.analysis.length === 0) {
    return (
      <div>
        <Header title="Reklamy" />
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-slate-500 mb-4">Brak danych reklamowych</p>
            <Link
              href="/monitor/ads/upload"
              className="inline-flex px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
            >
              Importuj raport reklam
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const scatterData = data.analysis
    .filter((a) => a.marginPct !== null)
    .map((a) => ({
      name: a.offerName.slice(0, 40),
      cost: a.totalCost,
      margin: a.marginPct,
    }));

  const columns = [
    {
      key: 'name',
      header: 'Oferta',
      className: 'max-w-sm',
      render: (a: AdAnalysis) =>
        a.offerId ? (
          <Link href={`/monitor/offers/${a.offerId}`} className="text-blue-600 hover:underline line-clamp-1">
            {a.offerName}
          </Link>
        ) : (
          <span className="line-clamp-1" title={a.offerName}>
            {a.offerName}
            <Badge variant="default" >brak dopasowania</Badge>
          </span>
        ),
    },
    { key: 'clicks', header: 'Kliknięcia', render: (a: AdAnalysis) => formatNumber(a.totalClicks) },
    { key: 'cost', header: 'Koszt', render: (a: AdAnalysis) => formatCurrency(a.totalCost) },
    { key: 'sales', header: 'Sprzedaż', render: (a: AdAnalysis) => formatCurrency(a.totalSales) },
    {
      key: 'roas',
      header: 'ROAS',
      render: (a: AdAnalysis) => (
        <span className={a.avgRoas >= 3 ? 'text-green-600 font-medium' : a.avgRoas >= 1 ? 'text-yellow-600' : 'text-red-600'}>
          {a.avgRoas.toFixed(2)}
        </span>
      ),
    },
    {
      key: 'margin',
      header: 'Marża %',
      render: (a: AdAnalysis) =>
        a.marginPct !== null ? (
          <span className={a.marginPct >= 20 ? 'text-green-600' : a.marginPct >= 0 ? 'text-yellow-600' : 'text-red-600'}>
            {a.marginPct.toFixed(1)}%
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
  ];

  return (
    <div>
      <Header title="Reklamy" />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm text-slate-500">Zakres danych:</span>
          <input
            type="date"
            value={pendingStart}
            onChange={(e) => setPendingStart(e.target.value)}
            className="text-sm border border-slate-300 rounded px-2 py-1"
          />
          <span className="text-sm text-slate-400">–</span>
          <input
            type="date"
            value={pendingEnd}
            onChange={(e) => setPendingEnd(e.target.value)}
            className="text-sm border border-slate-300 rounded px-2 py-1"
          />
          <button
            onClick={applyDateFilter}
            disabled={!pendingStart || !pendingEnd}
            className="px-3 py-1 bg-slate-700 text-white rounded text-sm hover:bg-slate-800 disabled:opacity-40"
          >
            Zastosuj
          </button>
          {startDate && endDate && (
            <span className="text-xs text-slate-400">
              (aktywny: {format(parseISO(startDate), 'dd.MM.yyyy')} – {format(parseISO(endDate), 'dd.MM.yyyy')})
            </span>
          )}
        </div>
        <Link
          href="/monitor/ads/upload"
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
        >
          Importuj raport
        </Link>
      </div>

      {/* Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        {data.burningBudget.length > 0 && (
          <Card>
            <CardHeader>
              <h3 className="font-semibold text-red-600">Palą budżet ({data.burningBudget.length})</h3>
              <p className="text-xs text-slate-500">Wysoki koszt reklam + niska/brak marży</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {data.burningBudget.slice(0, 5).map((a, i) => (
                  <div key={i} className="flex justify-between text-sm">
                    <span className="line-clamp-1 flex-1">{a.offerName}</span>
                    <span className="text-red-600 ml-2">{formatCurrency(a.totalCost)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {data.pushHarder.length > 0 && (
          <Card>
            <CardHeader>
              <h3 className="font-semibold text-green-600">Docisnąć ({data.pushHarder.length})</h3>
              <p className="text-xs text-slate-500">Wysoki ROAS + dobra marża</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {data.pushHarder.slice(0, 5).map((a, i) => (
                  <div key={i} className="flex justify-between text-sm">
                    <span className="line-clamp-1 flex-1">{a.offerName}</span>
                    <span className="text-green-600 ml-2">ROAS {a.avgRoas.toFixed(1)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Scatter chart */}
      {scatterData.length > 0 && (
        <Card className="mb-6">
          <CardHeader>
            <h3 className="font-semibold">Koszt reklamy vs Marża</h3>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="cost" name="Koszt" tick={{ fontSize: 12 }} />
                <YAxis dataKey="margin" name="Marża %" tick={{ fontSize: 12 }} />
                <Tooltip
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  formatter={(value: any, name: any) =>
                    name === 'Koszt' ? formatCurrency(Number(value)) : `${Number(value).toFixed(1)}%`
                  }
                />
                <Scatter data={scatterData} fill="#3b82f6" />
              </ScatterChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Full table */}
      <Card>
        <CardHeader>
          <h3 className="font-semibold">Wszystkie kampanie</h3>
        </CardHeader>
        <DataTable columns={columns} data={data.analysis} emptyMessage="Brak danych" />
      </Card>
    </div>
  );
}
