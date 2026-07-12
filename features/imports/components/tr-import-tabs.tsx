export type TrImportTab = 'sync' | 'manual';

interface TrImportTabsProps {
  activeTab: TrImportTab;
  onTabChange: (tab: TrImportTab) => void;
}

const tabs: Array<{ id: TrImportTab; label: string }> = [
  { id: 'sync', label: 'Synchronisation automatique' },
  { id: 'manual', label: 'Import CSV Manuel' },
];

export function TrImportTabs({ activeTab, onTabChange }: TrImportTabsProps) {
  return (
    <nav aria-label="Méthode d'import" className="flex border-b border-slate-100 mb-6">
      {tabs.map((tab, index) => (
        <button
          className={`${index > 0 ? 'ml-5 ' : ''}pb-2 text-sm font-semibold border-b-2 transition ${
            activeTab === tab.id
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          type="button"
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
