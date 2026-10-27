import { type ReactNode, useState } from 'react';

export function Tabs({
  tabs,
  defaultTab = 0,
  onChange,
}: {
  tabs: { label: string; count?: number; content: ReactNode }[];
  defaultTab?: number;
  onChange?: (index: number) => void;
}) {
  const [active, setActive] = useState(defaultTab);

  const handleSelect = (i: number) => {
    setActive(i);
    onChange?.(i);
  };

  return (
    <div>
      <div className="flex items-center gap-1 border-b border-slate-800 overflow-x-auto">
        {tabs.map((tab, i) => (
          <button
            key={i}
            onClick={() => handleSelect(i)}
            className={`px-4 py-2.5 text-sm font-medium transition-all border-b-2 whitespace-nowrap ${
              active === i
                ? 'text-blue-400 border-blue-500'
                : 'text-slate-500 border-transparent hover:text-slate-300 hover:border-slate-700'
            }`}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className={`ml-1.5 text-xs ${active === i ? 'text-blue-400' : 'text-slate-600'}`}>({tab.count})</span>
            )}
          </button>
        ))}
      </div>
      <div className="pt-5">{tabs[active]?.content}</div>
    </div>
  );
}
