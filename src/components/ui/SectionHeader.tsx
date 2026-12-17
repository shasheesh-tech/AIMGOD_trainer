import React from 'react';

interface SectionHeaderProps {
  index?: string;
  eyebrow?: string;
  title: string;
  description?: string;
  statusLabel?: string;
  statusValue?: string;
  ruler?: boolean;
  headerAction?: React.ReactNode;
  titleClassName?: string;
  className?: string;
}

/**
 * Standardized Precision Optics section header:
 * index + mono eyebrow, crisp title, >=13px sentence-case subtitle, optional tick ruler on key headers,
 * and right-aligned status indicator pill.
 */
export const SectionHeader: React.FC<SectionHeaderProps> = ({
  index,
  eyebrow,
  title,
  description,
  statusLabel,
  statusValue,
  ruler = false,
  headerAction,
  titleClassName = '',
  className = '',
}) => {
  return (
    <div
      className={`px-5 py-4 border-b border-lab-rule flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        ruler ? 'lab-header-ruler' : ''
      } ${className}`}
    >
      <div className="space-y-1 min-w-0">
        {(index || eyebrow) && (
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-lab-label">
            {index && <span className="text-console-cyan font-semibold">{index}</span>}
            {index && eyebrow && <span className="text-lab-bevel">/</span>}
            {eyebrow && <span>{eyebrow}</span>}
          </div>
        )}
        <h2
          className={`text-lg sm:text-xl font-display font-bold uppercase tracking-wide text-lab-peak leading-tight ${titleClassName}`}
        >
          {title}
        </h2>
        {description && (
          <p className="text-[13px] font-sans text-lab-ink/80 leading-snug max-w-2xl">
            {description}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {headerAction}
        {statusLabel && statusValue && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-lab-void border border-lab-rule">
            <span className="w-1.5 h-1.5 rounded-full bg-console-cyan shrink-0" />
            <span className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
              {statusLabel}:
            </span>
            <span className="text-[12px] font-mono font-semibold text-lab-peak">
              {statusValue}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
