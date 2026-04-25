'use client';

import { useEffect, useState, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { getProblemSuggestion, type ProblemType } from '@/lib/problemSuggestions';
import Link from 'next/link';
import {
  AlertTriangle,
  TrendingDown,
  DollarSign,
  Megaphone,
  ShoppingCart,
  Package,
  Wallet,
  Tag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface Problem {
  id: number;
  offerId: string;
  type: string;
  severity: string;
  title: string;
  description: string;
  value: number | null;
  status: string;
  detectedAt: string;
  lastCheckedAt: string;
  offer: { id: string; name: string; price: number; imageUrl: string | null };
}

const PROBLEM_CONFIG: Record<string, { icon: React.ElementType; label: string; borderClass: string; bgClass: string; iconClass: string }> = {
  NEGATIVE_MARGIN: { icon: AlertTriangle, label: 'Ujemna marża', borderClass: 'border-red-500', bgClass: 'bg-red-50', iconClass: 'text-red-600' },
  LOW_MARGIN: { icon: TrendingDown, label: 'Niska marża', borderClass: 'border-orange-500', bgClass: 'bg-orange-50', iconClass: 'text-orange-600' },
  HIGH_FEES: { icon: DollarSign, label: 'Wysokie opłaty', borderClass: 'border-red-500', bgClass: 'bg-red-50', iconClass: 'text-red-600' },
  HIGH_ADS_COST: { icon: Megaphone, label: 'Wysokie koszty reklam', borderClass: 'border-orange-500', bgClass: 'bg-orange-50', iconClass: 'text-orange-600' },
  NO_SALES: { icon: ShoppingCart, label: 'Brak sprzedaży', borderClass: 'border-yellow-500', bgClass: 'bg-yellow-50', iconClass: 'text-yellow-600' },
  LOW_STOCK: { icon: Package, label: 'Niski stan', borderClass: 'border-yellow-500', bgClass: 'bg-yellow-50', iconClass: 'text-yellow-600' },
  NO_PURCHASE_PRICE: { icon: Wallet, label: 'Brak ceny zakupu', borderClass: 'border-slate-400', bgClass: 'bg-slate-50', iconClass: 'text-slate-600' },
  HIGH_RETURN_RATE: { icon: TrendingDown, label: 'Wysokie zwroty', borderClass: 'border-orange-500', bgClass: 'bg-orange-50', iconClass: 'text-orange-600' },
  WRONG_CATEGORY: { icon: Tag, label: 'Niespójna kategoria', borderClass: 'border-blue-500', bgClass: 'bg-blue-50', iconClass: 'text-blue-600' },
};

const TYPE_PRIORITY: Record<string, number> = {
  NEGATIVE_MARGIN: 1, LOW_MARGIN: 2, HIGH_FEES: 3, HIGH_ADS_COST: 4,
  WRONG_CATEGORY: 5, NO_PURCHASE_PRICE: 6, NO_SALES: 7, LOW_STOCK: 8, HIGH_RETURN_RATE: 9,
};

export default function ProblemsPage() {
  const [problems, setProblems] = useState<Problem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedTypes, setExpandedTypes] = useState<Set<string>>(new Set());

  const loadProblems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/problems');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      // Show only OPEN and DISMISSED — exclude RESOLVED
      setProblems((data.problems as Problem[]).filter((p) => p.status !== 'RESOLVED'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Błąd ładowania problemów');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadProblems(); }, [loadProblems]);

  const handleToggleDismiss = async (problem: Problem) => {
    const action = problem.status === 'DISMISSED' ? 'reopen' : 'dismiss';
    await fetch('/api/problems', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, problemId: problem.id }),
    });
    loadProblems();
  };

  // Group by type
  const grouped = problems.reduce((acc, p) => {
    if (!acc[p.type]) acc[p.type] = [];
    acc[p.type].push(p);
    return acc;
  }, {} as Record<string, Problem[]>);

  const sortedTypes = Object.keys(grouped).sort(
    (a, b) => (TYPE_PRIORITY[a] ?? 99) - (TYPE_PRIORITY[b] ?? 99)
  );

  const toggleType = (type: string) => {
    setExpandedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type); else next.add(type);
      return next;
    });
  };

  return (
    <div>
      <Header title="Problemy" />

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="w-8 h-8" />
        </div>
      ) : error ? (
        <Card>
          <CardContent className="py-6 text-sm text-red-600">{error}</CardContent>
        </Card>
      ) : sortedTypes.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-slate-500">
            Brak aktywnych problemów
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-500 mb-2">
            {problems.filter((p) => p.status === 'OPEN').length} aktywnych problemów
          </p>
          {sortedTypes.map((type) => {
            const items = grouped[type];
            const config = PROBLEM_CONFIG[type] ?? {
              icon: AlertTriangle, label: type, borderClass: 'border-slate-400', bgClass: 'bg-slate-50', iconClass: 'text-slate-600',
            };
            const GroupIcon = config.icon;
            const isExpanded = expandedTypes.has(type);

            return (
              <Card key={type}>
                <button
                  onClick={() => toggleType(type)}
                  className={`w-full text-left border-l-4 ${config.borderClass} ${config.bgClass} p-4 hover:bg-opacity-70 transition-colors flex items-center justify-between`}
                >
                  <div className="flex items-center gap-3">
                    <GroupIcon className={`w-5 h-5 ${config.iconClass}`} />
                    <h4 className="text-base font-semibold text-slate-900">
                      {config.label} ({items.length})
                    </h4>
                  </div>
                  {isExpanded ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
                </button>
                {isExpanded && (
                  <CardContent className="pt-4">
                    {(() => {
                      const suggestion = getProblemSuggestion(type as ProblemType);
                      return (
                        <div className="mb-4 bg-blue-50 border border-blue-200 rounded-lg p-4">
                          <div className="flex items-start gap-3">
                            <span className="text-2xl">{suggestion.icon}</span>
                            <div className="flex-1">
                              <p className="font-semibold text-blue-900 mb-1">Sugestia: {suggestion.action}</p>
                              <p className="text-sm text-blue-700">{suggestion.details}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                    <div className="space-y-2">
                      {items.map((problem) => {
                        const severityConfig = {
                          HIGH: { badge: 'danger', text: 'Wysokie' },
                          MEDIUM: { badge: 'warning', text: 'Średnie' },
                          LOW: { badge: 'default', text: 'Niskie' },
                        }[problem.severity] ?? { badge: 'default', text: problem.severity };

                        return (
                          <div
                            key={problem.id}
                            className={`flex items-start gap-3 p-3 rounded-lg border ${
                              problem.status === 'DISMISSED'
                                ? 'bg-slate-50 border-slate-200 opacity-60'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={problem.status === 'DISMISSED'}
                              onChange={() => handleToggleDismiss(problem)}
                              className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2">
                                <Badge variant={severityConfig.badge as 'danger' | 'warning' | 'default'}>
                                  <span className="font-bold">{severityConfig.text}</span>
                                </Badge>
                                {problem.status === 'DISMISSED' && (
                                  <span className="text-xs text-slate-500 font-medium">Odznaczone</span>
                                )}
                              </div>
                              <Link
                                href={`/monitor/offers/${problem.offerId}`}
                                className="text-base font-semibold text-slate-900 hover:text-blue-600 hover:underline block line-clamp-1"
                              >
                                {problem.offer.name}
                              </Link>
                              <p className="text-sm text-slate-600 mt-1">{problem.description}</p>
                              <p className="text-xs text-slate-400 mt-1">
                                Wykryto: {new Date(problem.detectedAt).toLocaleDateString('pl-PL')}
                                {' • '}
                                Sprawdzono: {new Date(problem.lastCheckedAt).toLocaleDateString('pl-PL')}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
