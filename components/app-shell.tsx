import { Nav } from './nav';

export function AppShell({
  activeHref,
  children,
}: {
  activeHref: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[260px_1fr]">
        <aside className="border-b border-slate-200 bg-white px-4 py-4 lg:border-b-0 lg:border-r lg:px-5 lg:py-6">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase text-slate-500">Patrimoine</p>
            <h1 className="mt-1 text-xl font-semibold">Pilotage familial</h1>
          </div>
          <Nav activeHref={activeHref} />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
