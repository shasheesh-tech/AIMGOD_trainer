import React from 'react';

export interface CardProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  glow?: boolean;
  surface?: 'glass' | 'solid';
  className?: string;
  headerAction?: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  children,
  title,
  subtitle,
  badge,
  icon,
  glow = false,
  surface = 'glass',
  className = '',
  headerAction,
}) => {
  const surfaceClass =
    surface === 'solid'
      ? 'console-panel backdrop-blur-md'
      : 'bg-[#1A1A1A]/78 backdrop-blur-[3px]';

  return (
    <div
      className={`lab-panel relative rounded-lg ${surfaceClass} border transition-colors duration-150 flex flex-col ${
        glow
          ? 'border-console-muted'
          : 'border-console-raised hover:border-console-muted/80'
      } ${className}`}
    >
      {(title || subtitle || badge || icon || headerAction) && (
        <div className="group flex items-center justify-between px-5 py-3.5 border-b border-console-raised">
          <div className="flex items-center gap-2.5">
            {icon && (
              <div className="w-8 h-8 rounded border border-console-raised bg-console-base flex items-center justify-center text-console-cyan/90 shrink-0 group-hover:border-console-cyan/50 transition-colors">
                <span className="symbol-interactive inline-flex">{icon}</span>
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                {title && (
                  <h3 className="font-display font-bold text-xs tracking-wider uppercase title-chrome">
                    {title}
                  </h3>
                )}
                {badge}
              </div>
              {subtitle && (
                <p className="text-[11px] text-console-text/80 mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>
          {headerAction && <div>{headerAction}</div>}
        </div>
      )}

      <div className="p-4 flex-1 flex flex-col">{children}</div>
    </div>
  );
};
