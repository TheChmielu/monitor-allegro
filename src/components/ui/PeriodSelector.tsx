'use client';

import { useMemo } from 'react';
import {
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  subWeeks,
  subMonths,
  format,
} from 'date-fns';
import { pl } from 'date-fns/locale';

export type PeriodKey = 'this_week' | 'prev_week' | 'this_month' | 'prev_month';

export interface PeriodRange {
  start: string; // ISO date yyyy-MM-dd
  end: string;
  label: string;
}

const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
  { key: 'this_week', label: 'Ten tydzień' },
  { key: 'prev_week', label: 'Poprzedni tydzień' },
  { key: 'this_month', label: 'Ten miesiąc' },
  { key: 'prev_month', label: 'Poprzedni miesiąc' },
];

function computeRange(key: PeriodKey): PeriodRange {
  const now = new Date();
  const weekOpts = { locale: pl } as const;

  switch (key) {
    case 'this_week': {
      const s = startOfWeek(now, weekOpts);
      const e = endOfWeek(now, weekOpts);
      return { start: format(s, 'yyyy-MM-dd'), end: format(e, 'yyyy-MM-dd'), label: 'Ten tydzień' };
    }
    case 'prev_week': {
      const prev = subWeeks(now, 1);
      const s = startOfWeek(prev, weekOpts);
      const e = endOfWeek(prev, weekOpts);
      return { start: format(s, 'yyyy-MM-dd'), end: format(e, 'yyyy-MM-dd'), label: 'Poprzedni tydzień' };
    }
    case 'this_month': {
      const s = startOfMonth(now);
      const e = endOfMonth(now);
      return { start: format(s, 'yyyy-MM-dd'), end: format(e, 'yyyy-MM-dd'), label: 'Ten miesiąc' };
    }
    case 'prev_month': {
      const prev = subMonths(now, 1);
      const s = startOfMonth(prev);
      const e = endOfMonth(prev);
      return { start: format(s, 'yyyy-MM-dd'), end: format(e, 'yyyy-MM-dd'), label: 'Poprzedni miesiąc' };
    }
  }
}

export function usePeriodRange(key: PeriodKey): PeriodRange {
  return useMemo(() => computeRange(key), [key]);
}

export function PeriodSelector({
  value,
  onChange,
}: {
  value: PeriodKey;
  onChange: (key: PeriodKey) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1 mb-4">
      {PERIOD_OPTIONS.map((opt) => (
        <button
          key={opt.key}
          onClick={() => onChange(opt.key)}
          className={`px-3 py-1.5 text-sm rounded-lg font-medium transition-colors ${
            value === opt.key
              ? 'bg-blue-600 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
