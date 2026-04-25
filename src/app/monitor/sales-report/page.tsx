'use client';

import { useState, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Upload, FileSpreadsheet, CheckCircle, Download, AlertCircle, ExternalLink } from 'lucide-react';
import type { AnalyzeResponse, EnrichedReportRow } from '@/lib/salesReport/types';

type SortKey = 'offerName' | 'unitsSold' | 'salesValue' | 'purchaseCost' | 'marginPLN' | 'marginPct';

function formatPLN(value: number | null): string {
  if (value === null) return '—';
  return new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' }).format(value);
}

function marginColor(pct: number | null): string {
  if (pct === null) return 'text-slate-400';
  if (pct < 0) return 'text-red-600 font-medium';
  if (pct < 10) return 'text-orange-600 font-medium';
  if (pct < 20) return 'text-yellow-600 font-medium';
  return 'text-green-600 font-medium';
}

function MatchBadge({ status }: { status: EnrichedReportRow['matchStatus'] }) {
  if (status === 'id') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
        ID
      </span>
    );
  }
  if (status === 'fuzzy') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
        Fuzzy
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
      Brak
    </span>
  );
}

export default function SalesReportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('marginPct');
  const [sortDesc, setSortDesc] = useState(true);

  const handleFile = useCallback((f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer.files[0];
      if (f) handleFile(f);
    },
    [handleFile]
  );

  async function handleAnalyze() {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/sales-report/analyze', { method: 'POST', body: formData });
      const data = await res.json();
      if (res.ok) {
        setResult(data as AnalyzeResponse);
      } else {
        setError(data.error);
      }
    } catch {
      setError('Błąd przesyłania pliku');
    } finally {
      setUploading(false);
    }
  }

  async function handleExport() {
    if (!file) return;
    setExporting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/sales-report/export', { method: 'POST', body: formData });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `analiza-marz-${new Date().toISOString().split('T')[0]}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const data = await res.json();
        setError(data.error ?? 'Błąd eksportu');
      }
    } catch {
      setError('Błąd eksportu pliku');
    } finally {
      setExporting(false);
    }
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDesc((d) => !d);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  }

  const sortedRows = result
    ? [...result.rows].sort((a, b) => {
        const av = a[sortKey] ?? (sortDesc ? -Infinity : Infinity);
        const bv = b[sortKey] ?? (sortDesc ? -Infinity : Infinity);
        if (typeof av === 'string' && typeof bv === 'string') {
          return sortDesc ? bv.localeCompare(av, 'pl') : av.localeCompare(bv, 'pl');
        }
        return sortDesc ? (bv as number) - (av as number) : (av as number) - (bv as number);
      })
    : [];

  function SortHeader({ label, k }: { label: string; k: SortKey }) {
    const active = sortKey === k;
    return (
      <th
        className="px-3 py-2 text-left text-xs font-medium text-slate-500 uppercase tracking-wide cursor-pointer hover:text-slate-700 select-none whitespace-nowrap"
        onClick={() => toggleSort(k)}
      >
        {label}
        {active && <span className="ml-1">{sortDesc ? '↓' : '↑'}</span>}
      </th>
    );
  }

  const { summary } = result ?? {};

  return (
    <div>
      <Header title="Raport sprzedaży" />

      <div className="space-y-6">
        <Card className="max-w-2xl">
          <CardHeader>
            <h3 className="font-semibold">Analiza marży z raportu Allegro Analytics</h3>
            <p className="text-sm text-slate-500 mt-1">
              Wgraj raport &quot;Wg ofert&quot; pobrany z panelu Allegro Analytics. Narzędzie
              obliczy marżę na podstawie cen zakupu z Fakturowni.
            </p>
          </CardHeader>
          <CardContent>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={`relative border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
                dragOver ? 'border-blue-400 bg-blue-50' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              {file ? (
                <div className="flex flex-col items-center gap-2">
                  <FileSpreadsheet className="w-10 h-10 text-green-500" />
                  <p className="font-medium">{file.name}</p>
                  <p className="text-sm text-slate-500">{(file.size / 1024).toFixed(1)} KB</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <Upload className="w-10 h-10 text-slate-400" />
                  <p className="text-slate-600">Przeciągnij plik XLSX lub kliknij aby wybrać</p>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </div>
              )}
            </div>

            {file && (
              <div className="mt-4 flex gap-3">
                <button
                  onClick={handleAnalyze}
                  disabled={uploading}
                  className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium text-sm"
                >
                  {uploading ? 'Analizowanie...' : 'Oblicz marże'}
                </button>
                {result && (
                  <button
                    onClick={handleExport}
                    disabled={exporting}
                    className="flex items-center gap-2 px-4 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium text-sm"
                  >
                    <Download className="w-4 h-4" />
                    {exporting ? 'Eksportowanie...' : 'Eksportuj XLSX'}
                  </button>
                )}
              </div>
            )}

            {error && (
              <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-sm text-red-800">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                {error}
              </div>
            )}
          </CardContent>
        </Card>

        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 max-w-5xl">
            {[
              { label: 'Ofert w raporcie', value: summary.total },
              { label: 'Dopasowanych', value: summary.matched },
              { label: 'Z ceną zakupu', value: summary.withPrice },
              {
                label: 'Łączny przychód',
                value: formatPLN(summary.totalRevenue),
              },
              {
                label: 'Łączna marża',
                value: formatPLN(summary.totalMargin),
              },
              {
                label: 'Śr. marża %',
                value:
                  summary.avgMarginPct !== null
                    ? `${summary.avgMarginPct.toFixed(1)}%`
                    : '—',
              },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-3">
                <p className="text-xs text-slate-500">{kpi.label}</p>
                <p className="text-lg font-semibold text-slate-800 mt-0.5">{kpi.value}</p>
              </div>
            ))}
          </div>
        )}

        {result && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">
                  Wyniki analizy{' '}
                  <span className="text-slate-500 font-normal text-sm">
                    ({result.rows.length} ofert)
                  </span>
                </h3>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <CheckCircle className="w-3.5 h-3.5 text-green-500" />
                  Kliknij nagłówek kolumny aby sortować
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <SortHeader label="Nazwa oferty" k="offerName" />
                      <SortHeader label="Sprzedane szt." k="unitsSold" />
                      <SortHeader label="Śr. cena" k="salesValue" />
                      <SortHeader label="Wartość sprzedaży" k="salesValue" />
                      <SortHeader label="Koszt zakupu" k="purchaseCost" />
                      <SortHeader label="Marża PLN" k="marginPLN" />
                      <SortHeader label="Marża %" k="marginPct" />
                      <th className="px-3 py-2 text-left text-xs font-medium text-slate-500 uppercase tracking-wide whitespace-nowrap">
                        Dopasowanie
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedRows.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="px-3 py-2 max-w-xs">
                          <div className="flex items-start gap-2">
                            <span className="line-clamp-2 text-slate-700 flex-1">{row.offerName}</span>
                            <div className="flex items-center gap-1 flex-shrink-0 mt-0.5">
                              <a
                                href={`https://allegro.pl/oferta/${row.offerId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Otwórz na Allegro"
                                className="text-orange-500 hover:text-orange-700"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                              {row.fakturowniaUrl && (
                                <a
                                  href={row.fakturowniaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Otwórz w Fakturowni"
                                  className="text-blue-500 hover:text-blue-700"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2 tabular-nums">{row.unitsSold}</td>
                        <td className="px-3 py-2 tabular-nums">
                          {formatPLN(row.avgPrice)}
                        </td>
                        <td className="px-3 py-2 tabular-nums">
                          {formatPLN(row.salesValue)}
                        </td>
                        <td className="px-3 py-2 tabular-nums">
                          {formatPLN(row.purchaseCost)}
                        </td>
                        <td
                          className={`px-3 py-2 tabular-nums ${marginColor(row.marginPct)}`}
                        >
                          {formatPLN(row.marginPLN)}
                        </td>
                        <td
                          className={`px-3 py-2 tabular-nums ${marginColor(row.marginPct)}`}
                        >
                          {row.marginPct !== null ? `${row.marginPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <MatchBadge status={row.matchStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
