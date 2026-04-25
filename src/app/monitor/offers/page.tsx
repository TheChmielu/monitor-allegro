'use client';

import { useEffect, useState, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { formatCurrency, formatNumber } from '@/lib/utils';
import { Search, ExternalLink } from 'lucide-react';
import Link from 'next/link';

interface Offer {
  id: string;
  name: string;
  price: number;
  stock: number;
  status: string;
  visits: number;
  watchers: number;
  externalId: string | null;
  updatedAt: string;
  margin?: number;
  marginPct?: number;
  revenue?: number;
}

const statusBadge = (status: string) => {
  const variant = status === 'ACTIVE' ? 'success' : status === 'INACTIVE' ? 'warning' : 'default';
  return <Badge variant={variant}>{status}</Badge>;
};

export default function OffersPage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('marginPct-desc');

  const fetchOffers = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: page.toString(), limit: '50' });
    if (search) params.set('search', search);
    if (statusFilter) params.set('status', statusFilter);
    if (sortBy) params.set('sort', sortBy);

    const res = await fetch(`/api/allegro/offers?${params}`);
    const data = await res.json();
    setOffers(data.offers ?? []);
    setTotalPages(data.totalPages ?? 1);
    setLoading(false);
  }, [page, search, statusFilter, sortBy]);

  useEffect(() => {
    fetchOffers();
  }, [fetchOffers]);

  const columns = [
    {
      key: 'name',
      header: 'Nazwa',
      className: 'max-w-md',
      render: (o: Offer) => (
        <Link href={`/monitor/offers/${o.id}`} className="text-blue-600 hover:underline line-clamp-1">
          {o.name}
        </Link>
      ),
    },
    {
      key: 'marginPct',
      header: 'Marża %',
      render: (o: Offer) => {
        if (o.marginPct === undefined || o.marginPct === null) return <span className="text-slate-400 text-sm">—</span>;
        const color = o.marginPct < 0 ? 'text-red-600' : o.marginPct < 10 ? 'text-orange-600' : 'text-green-600';
        return <span className={`font-medium ${color}`}>{o.marginPct.toFixed(1)}%</span>;
      },
    },
    {
      key: 'margin',
      header: 'Marża netto',
      render: (o: Offer) => {
        if (o.margin === undefined || o.margin === null) return <span className="text-slate-400 text-sm">—</span>;
        const color = o.margin < 0 ? 'text-red-600' : o.margin < 50 ? 'text-orange-600' : 'text-green-600';
        return <span className={color}>{formatCurrency(o.margin)}</span>;
      },
    },
    {
      key: 'revenue',
      header: 'Przychód',
      render: (o: Offer) => (o.revenue !== undefined && o.revenue !== null) ? formatCurrency(o.revenue) : <span className="text-slate-400 text-sm">—</span>,
    },
    {
      key: 'price',
      header: 'Cena',
      render: (o: Offer) => formatCurrency(o.price),
    },
    {
      key: 'stock',
      header: 'Stock',
      render: (o: Offer) => (
        <span className={o.stock === 0 ? 'text-red-600 font-medium' : ''}>
          {formatNumber(o.stock)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (o: Offer) => statusBadge(o.status),
    },
    {
      key: 'actions',
      header: 'Akcje',
      render: (o: Offer) => (
        <a
          href={`https://allegro.pl/oferta/${o.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-orange-600 hover:text-orange-700 transition-colors"
          title="Otwórz na Allegro"
          onClick={(e) => e.stopPropagation()}
        >
          <ExternalLink className="w-4 h-4" />
        </a>
      ),
    },
  ];

  return (
    <div>
      <Header title="Oferty" />

      <Card className="mb-4">
        <div className="px-4 py-3 flex items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Szukaj oferty..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Wszystkie statusy</option>
            <option value="ACTIVE">Aktywne</option>
            <option value="INACTIVE">Nieaktywne</option>
            <option value="ENDED">Zakończone</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[200px]"
          >
            <option value="marginPct-desc">Marża % (malejąco)</option>
            <option value="marginPct-asc">Marża % (rosnąco)</option>
            <option value="margin-desc">Marża netto (malejąco)</option>
            <option value="margin-asc">Marża netto (rosnąco)</option>
            <option value="revenue-desc">Przychód (malejąco)</option>
            <option value="revenue-asc">Przychód (rosnąco)</option>
            <option value="name-asc">Nazwa (A-Z)</option>
            <option value="name-desc">Nazwa (Z-A)</option>
          </select>
        </div>
      </Card>

      <Card>
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner className="w-8 h-8" />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={offers}
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            emptyMessage="Brak ofert. Kliknij Synchronizuj aby pobrać dane z Allegro."
          />
        )}
      </Card>
    </div>
  );
}
