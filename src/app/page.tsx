import Link from 'next/link';
import { ShoppingBag, FileText, Settings } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="container mx-auto px-4 py-16">
        {/* Header */}
        <div className="text-center mb-16">
          <h1 className="text-5xl font-bold text-slate-900 mb-4">
            🚀 Narzędzia Luminarex
          </h1>
          <p className="text-xl text-slate-600">
            Centrum zarządzania narzędziami i dashboardami
          </p>
        </div>

        {/* Kafelki */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {/* Monitor Allegro */}
          <Link
            href="/monitor/dashboard"
            className="group block p-8 bg-white rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-300 border-2 border-transparent hover:border-blue-500"
          >
            <div className="flex items-center gap-4 mb-4">
              <div className="p-4 bg-blue-100 rounded-xl group-hover:bg-blue-500 transition-colors">
                <ShoppingBag className="w-8 h-8 text-blue-600 group-hover:text-white" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                Monitor Allegro
              </h2>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Dashboard sprzedaży Allegro: marże, opłaty, reklamy Ads, sugestie optymalizacji
            </p>
            <div className="mt-6 flex items-center text-blue-600 font-medium group-hover:translate-x-2 transition-transform">
              Otwórz →
            </div>
          </Link>

          {/* Fakturownia - Coming Soon */}
          <div className="group block p-8 bg-white rounded-2xl shadow-lg border-2 border-dashed border-slate-300 opacity-60">
            <div className="flex items-center gap-4 mb-4">
              <div className="p-4 bg-slate-100 rounded-xl">
                <FileText className="w-8 h-8 text-slate-400" />
              </div>
              <h2 className="text-2xl font-bold text-slate-500">
                Monitor Fakturowni
              </h2>
            </div>
            <p className="text-slate-500 leading-relaxed">
              Dashboard faktur i płatności
            </p>
            <div className="mt-6 text-slate-400 font-medium">
              Wkrótce...
            </div>
          </div>

          {/* Inne narzędzie - Coming Soon */}
          <div className="group block p-8 bg-white rounded-2xl shadow-lg border-2 border-dashed border-slate-300 opacity-60">
            <div className="flex items-center gap-4 mb-4">
              <div className="p-4 bg-slate-100 rounded-xl">
                <Settings className="w-8 h-8 text-slate-400" />
              </div>
              <h2 className="text-2xl font-bold text-slate-500">
                Kolejne narzędzie
              </h2>
            </div>
            <p className="text-slate-500 leading-relaxed">
              Miejsce na kolejny dashboard
            </p>
            <div className="mt-6 text-slate-400 font-medium">
              Wkrótce...
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center mt-16 text-slate-500">
          <p className="text-sm">
            Luminarex Tools © {new Date().getFullYear()}
          </p>
        </div>
      </div>
    </div>
  );
}
