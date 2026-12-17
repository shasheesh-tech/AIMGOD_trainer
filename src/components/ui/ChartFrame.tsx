import React from 'react';
import { StyledTooltip } from './StyledTooltip';

interface ChartFrameProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  tooltipTitle?: string;
  tooltipContent?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Shared instrumentation container for SVG charts and diagnostic visualizations.
 */
export const ChartFrame: React.FC<ChartFrameProps> = ({
  title,
  subtitle,
  icon,
  tooltipTitle,
  tooltipContent,
  headerRight,
  children,
  className = '',
}) => {
  return (
    <section className={`lab-surface-hairline rounded-md p-4 sm:p-5 flex flex-col justify-between gap-3.5 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 pb-2.5 border-b border-lab-rule">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-lab-peak font-semibold">
            {icon && <span className="text-console-cyan inline-flex shrink-0">{icon}</span>}
            <span>{title}</span>
            {tooltipContent && (
              <StyledTooltip label={tooltipTitle ?? title} content={tooltipContent} />
            )}
          </div>
          {subtitle && (
            <p className="text-[13px] font-sans text-lab-label leading-snug">{subtitle}</p>
          )}
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      <div className="flex-1 flex flex-col">{children}</div>
    </section>
  );
};
