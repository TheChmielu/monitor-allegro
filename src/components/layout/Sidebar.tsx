'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingBag,
  Receipt,
  Megaphone,
  Settings,
  BarChart3,
  LogOut,
  Home,
  TrendingUp,
  FileSpreadsheet,
  AlertTriangle,
} from 'lucide-react';

const navigation = [
  { name: 'Dashboard', href: '/monitor/dashboard', icon: LayoutDashboard },
  { name: 'Problemy', href: '/monitor/problems', icon: AlertTriangle },
  { name: 'Oferty', href: '/monitor/offers', icon: ShoppingBag },
  { name: 'Billing', href: '/monitor/billing', icon: Receipt },
  { name: 'Reklamy', href: '/monitor/ads', icon: Megaphone },
  { name: 'Raport sprzedaży', href: '/monitor/sales-report', icon: FileSpreadsheet },
  { name: 'Ocena potencjału', href: '/monitor/offers/potential', icon: TrendingUp },
  { name: 'Ustawienia', href: '/monitor/settings', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  return (
    <aside className="fixed left-0 top-0 h-screen w-60 bg-slate-800 text-slate-200 flex flex-col">
      <div className="p-4 border-b border-slate-700">
        <Link href="/monitor/dashboard" className="flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-blue-400" />
          <span className="font-bold text-lg">Monitor Allegro</span>
        </Link>
      </div>
      <div className="px-3 pt-3 pb-2">
        <Link
          href="/"
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
        >
          <Home className="w-5 h-5" />
          Wszystkie narzędzia
        </Link>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {navigation.map((item) => {
          // Pick the longest matching href so /offers/potential doesn't also highlight /offers
          const activeHref = navigation
            .filter((n) => pathname === n.href || pathname.startsWith(n.href + '/'))
            .sort((a, b) => b.href.length - a.href.length)[0]?.href;
          const isActive = item.href === activeHref;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              <item.icon className="w-5 h-5" />
              {item.name}
            </Link>
          );
        })}
      </nav>
      <div className="p-3 border-t border-slate-700">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors w-full"
        >
          <LogOut className="w-5 h-5" />
          Wyloguj
        </button>
      </div>
    </aside>
  );
}
