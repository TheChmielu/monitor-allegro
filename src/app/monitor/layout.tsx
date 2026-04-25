import { Sidebar } from '@/components/layout/Sidebar';

export const metadata = {
  title: 'Monitor Allegro - Luminarex',
  description: 'Dashboard sprzedaży Allegro',
};

export default function MonitorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Sidebar />
      <main className="ml-60 min-h-screen p-8 bg-slate-50" style={{ transform: 'none', position: 'relative' }}>
        {children}
      </main>
    </>
  );
}
