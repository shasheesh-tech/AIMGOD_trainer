import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'cyan' | 'amber' | 'emerald' | 'rose' | 'neutral';
  size?: 'sm' | 'md';
  pulse?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'cyan',
  size = 'sm',
  pulse = false,
  className = '',
}) => {
  const sizeStyles = {
    sm: 'text-[11px] px-2.5 py-0.5 tracking-wider',
    md: 'text-[11px] px-2.5 py-0.5 tracking-widest',
  };

  const variantStyles = {
    cyan: 'bg-lab-recess text-console-cyan border border-console-cyan/40',
    amber: 'bg-signal-warn-dim text-signal-warn border border-[var(--signal-warn-border)]',
    emerald: 'bg-signal-ok-dim text-signal-ok border border-[var(--signal-ok-border)]',
    rose: 'bg-signal-danger-dim text-signal-danger border border-[var(--signal-danger-border)]',
    neutral: 'bg-lab-void text-lab-ink border border-lab-bevel',
  };

  const dotStyles = {
    cyan: 'bg-console-cyan',
    amber: 'bg-signal-warn',
    emerald: 'bg-signal-ok',
    rose: 'bg-signal-danger',
    neutral: 'bg-lab-ink',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono uppercase font-semibold rounded-sm border ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
    >
      {pulse && (
        <span className="relative flex h-1.5 w-1.5">
          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dotStyles[variant]}`} />
          <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${dotStyles[variant]}`} />
        </span>
      )}
      {children}
    </span>
  );
};
