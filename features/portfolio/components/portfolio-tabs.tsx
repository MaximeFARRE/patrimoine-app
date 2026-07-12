export type PortfolioTab = 'synthese' | 'positions' | 'operations' | 'devises';

interface PortfolioTabsProps {
  activeTab: PortfolioTab;
  activePositionsCount: number;
  onTabChange: (tab: PortfolioTab) => void;
}

const tabs: Array<{ id: PortfolioTab; label: string }> = [
  { id: 'synthese', label: 'Synthèse' },
  { id: 'positions', label: 'Positions' },
  { id: 'operations', label: 'Opérations & Actifs' },
  { id: 'devises', label: 'Cours & Devises' },
];

export function PortfolioTabs({
  activeTab,
  activePositionsCount,
  onTabChange,
}: PortfolioTabsProps) {
  return (
    <div className="mb-6 border-b border-slate-200">
      <nav className="flex space-x-6 text-sm font-medium">
        {tabs.map((tab) => {
          const label =
            tab.id === 'positions' ? `${tab.label} (${activePositionsCount})` : tab.label;

          return (
            <button
              className={`border-b-2 pb-3 px-1 transition ${
                activeTab === tab.id
                  ? 'border-slate-900 text-slate-950 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
            >
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
