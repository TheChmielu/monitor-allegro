'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Header } from '@/components/layout/Header';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { CheckCircle, XCircle, ExternalLink, Database } from 'lucide-react';

function FakturowniaSync() {
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<{ total: number; matched: number; updated: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSync() {
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch('/api/fakturownia/sync', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setResult(data);
      } else {
        setError(data.error);
      }
    } catch {
      setError('Błąd połączenia');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-3">
      <button
        onClick={handleSync}
        disabled={syncing}
        className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 text-sm font-medium"
      >
        <Database className="w-4 h-4" />
        {syncing ? 'Pobieranie...' : 'Pobierz ceny zakupu'}
      </button>
      {result && (
        <p className="text-sm text-green-700">
          Produktów w Fakturowni: {result.total}. Dopasowano: {result.matched}. Zaktualizowano: {result.updated}.
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

function SettingsContent() {
  const searchParams = useSearchParams();
  const [connected, setConnected] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncLogs, setSyncLogs] = useState<Array<{
    id: number;
    type: string;
    status: string;
    message: string | null;
    itemCount: number;
    duration: number;
    createdAt: string;
  }>>([]);

  const justConnected = searchParams.get('connected') === 'true';
  const error = searchParams.get('error');

  useEffect(() => {
    async function checkStatus() {
      try {
        const [statusRes, logsRes] = await Promise.all([
          fetch('/api/auth/status'),
          fetch('/api/allegro/sync'),
        ]);
        const statusData = await statusRes.json();
        const logsData = await logsRes.json();
        setConnected(statusData.connected);
        setSyncLogs(logsData.logs ?? []);
      } catch {
        setConnected(false);
      } finally {
        setLoading(false);
      }
    }
    checkStatus();
  }, []);

  return (
    <div>
      <Header title="Ustawienia" />

      {justConnected && (
        <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-green-800 text-sm">
          Pomyślnie połączono z Allegro!
        </div>
      )}
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm">
          Błąd: {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <h3 className="font-semibold">Fakturownia - ceny zakupu</h3>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-500 mb-3">
              Pobiera ceny zakupu produktów z Fakturowni i dopasowuje do ofert Allegro po EAN/SKU/nazwie.
            </p>
            <FakturowniaSync />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="font-semibold">Połączenie z Allegro</h3>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Spinner />
            ) : connected ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-green-600">
                  <CheckCircle className="w-5 h-5" />
                  <span className="font-medium">Połączono</span>
                </div>
                <button
                  onClick={async () => {
                    await fetch('/api/auth/disconnect', { method: 'POST' });
                    setConnected(false);
                  }}
                  className="px-4 py-2 text-sm border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
                >
                  Rozłącz
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-slate-500">
                  <XCircle className="w-5 h-5" />
                  <span>Nie połączono</span>
                </div>
                <a
                  href="/auth/allegro"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
                >
                  <ExternalLink className="w-4 h-4" />
                  Połącz z Allegro
                </a>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="font-semibold">Historia synchronizacji</h3>
          </CardHeader>
          <CardContent>
            {syncLogs.length === 0 ? (
              <p className="text-sm text-slate-400">Brak logów synchronizacji</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {syncLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between text-sm py-1.5 border-b border-slate-100 last:border-0">
                    <div className="flex items-center gap-2">
                      <Badge variant={log.status === 'SUCCESS' ? 'success' : 'danger'}>
                        {log.type}
                      </Badge>
                      <span className="text-slate-500">
                        {log.itemCount} elem. / {(log.duration / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <span className="text-slate-400">
                      {new Date(log.createdAt).toLocaleString('pl-PL')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<Spinner className="w-8 h-8" />}>
      <SettingsContent />
    </Suspense>
  );
}
