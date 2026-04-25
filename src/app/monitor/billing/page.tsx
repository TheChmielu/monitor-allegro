'use client';

import { useEffect, useState, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Spinner } from '@/components/ui/Spinner';
import { formatCurrency } from '@/lib/utils';
import Link from 'next/link';

interface BillingEntry {
  id: string;
  offerId: string | null;
  type: string;
  amount: number;
  description: string | null;
  occurredAt: string;
  offer?: { name: string } | null;
}

export default function BillingPage() {
  const [entries, setEntries] = useState<BillingEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/allegro/billing?page=${page}&limit=50`);
    const data = await res.json();
    setEntries(data.entries ?? []);
    setTotalPages(data.totalPages ?? 1);
    setLoading(false);
  }, [page]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const columns = [
    {
      key: 'occurredAt',
      header: 'Data',
      render: (e: BillingEntry) => new Date(e.occurredAt).toLocaleDateString('pl-PL'),
    },
    {
      key: 'offer',
      header: 'Oferta',
      className: 'max-w-sm',
      render: (e: BillingEntry) =>
        e.offerId ? (
          <Link href={`/monitor/offers/${e.offerId}`} className="text-blue-600 hover:underline line-clamp-1">
            {e.offer?.name ?? e.offerId}
          </Link>
        ) : (
          <span className="text-slate-400">—</span>
        ),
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
        <span className={e.amount < 0 ? 'text-red-600 font-medium' : 'text-green-600 font-medium'}>
          {formatCurrency(e.amount)}
        </span>
      ),
    },
  ];

  return (
    <div>
      <Header title="Billing" />
      <Card>
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner className="w-8 h-8" />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={entries}
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            emptyMessage="Brak wpisów billing. Kliknij Synchronizuj aby pobrać dane."
          />
        )}
      </Card>
    </div>
  );
}
