import React from 'react';

export interface TabStripItem<T extends string> {
  id: T;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
}

interface TabStripProps<T extends string> {
  items: readonly TabStripItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Shared accessible segmented tab bar with cyan active lamp and bottom rule alignment.
 */
export function TabStrip<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  className = '',
}: TabStripProps<T>) {
  return (
    <nav
      aria-label={ariaLabel}
      className={`flex items-center gap-1.5 border-b border-lab-rule pb-2.5 overflow-x-auto ${className}`}
    >
      {items.map((item) => {
        const active = activeId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`group tactile-press lock-on-card inline-flex items-center gap-2 px-3.5 py-2 rounded-sm text-xs font-mono font-medium uppercase tracking-wider border cursor-pointer shrink-0 console-focus ${
              active
                ? 'bg-lab-chassis border-lab-bevel text-lab-peak'
                : 'bg-lab-void/70 border-lab-rule text-lab-label hover:text-lab-peak hover:border-lab-bevel'
            }`}
          >
            {active && <span className="w-1.5 h-1.5 rounded-full bg-console-cyan shrink-0" />}
            {item.icon && (
              <span className={`inline-flex ${active ? 'text-console-cyan' : 'text-lab-label group-hover:text-lab-ink'}`}>
                {item.icon}
              </span>
            )}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className="px-1.5 py-0.5 rounded-sm bg-lab-void border border-lab-rule text-[11px] text-lab-ink tabular-nums">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
