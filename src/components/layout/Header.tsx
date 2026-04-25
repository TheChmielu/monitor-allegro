'use client';

import { RefreshCw } from 'lucide-react';
import { useState } from 'react';

export function Header({ title }: { title: string }) {
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);

  async function handleSync() {
    setSyncing(true);
    setLastResult(null);
    try {
      const res = await fetch('/api/allegro/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'ALL', deep: true }),
      });
      let data: Record<string, unknown> = {};
      try {
        data = await res.json();
      } catch {
        // non-JSON response (e.g. 502 HTML from proxy)
      }
      if (res.ok) {
        setLastResult((data.message as string) ?? 'Synchronizacja uruchomiona w tle...');
      } else {
        const msg = (data.error as string) ?? (data.message as string) ?? `HTTP ${res.status}`;
        setLastResult(`Błąd: ${msg}`);
      }
    } catch {
      setLastResult('Błąd połączenia');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <header className="flex items-center justify-between mb-6">
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <div className="flex items-center gap-3">
        {lastResult && (
          <span className="text-sm text-slate-600">{lastResult}</span>
        )}
        <button
          onClick={handleSync}
          disabled={syncing}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm font-medium transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Synchronizacja...' : 'Synchronizuj'}
        </button>
      </div>
    </header>
  );
}
