import React from 'react';

interface StationHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  statusLabel: string;
  statusValue: string;
  headerAction?: React.ReactNode;
  titleClassName?: string;
}

/**
 * Shared section header pattern used identically across Stations 01, 02, and 03.
 */
export const StationHeader: React.FC<StationHeaderProps> = ({
  eyebrow,
  title,
  description,
  statusLabel,
  statusValue,
  headerAction,
  titleClassName = 'title-cyan-chrome',
}) => {
  return (
    <div className="px-5 py-4 border-b border-console-raised flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-1 min-w-0">
        <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-console-cyan/85 font-semibold">
          {eyebrow}
        </div>
        <h2 className={`text-lg sm:text-xl font-display font-extrabold uppercase tracking-wide truncate ${titleClassName}`}>
          {title}
        </h2>
        <p className="text-xs text-console-text/85 truncate">{description}</p>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {headerAction}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-console-base border border-console-raised">
          <span className="w-1.5 h-1.5 rounded-full bg-console-cyan shrink-0" />
          <span className="text-[10px] font-mono uppercase tracking-wider text-console-text/80">
            {statusLabel}:
          </span>
          <span className="text-[11px] font-display font-bold uppercase tracking-wide text-console-bright">
            {statusValue}
          </span>
        </div>
      </div>
    </div>
  );
};
