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
    sm: 'text-[10px] px-2 py-0.5 tracking-wider',
    md: 'text-[11px] px-2.5 py-0.5 tracking-widest',
  };

  const variantStyles = {
    cyan: 'bg-console-panel text-console-text border border-console-raised',
    amber: 'bg-brand-amber/10 text-brand-amber border border-brand-amber/30',
    emerald: 'bg-brand-emerald/10 text-brand-emerald border border-brand-emerald/30',
    rose: 'bg-brand-rose/10 text-brand-rose border border-brand-rose/30',
    neutral: 'bg-console-base text-console-bright border border-console-raised',
  };

  const dotStyles = {
    cyan: 'bg-console-cyan',
    amber: 'bg-brand-amber',
    emerald: 'bg-brand-emerald',
    rose: 'bg-brand-rose',
    neutral: 'bg-console-text',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono uppercase font-semibold rounded-full border backdrop-blur-sm ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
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
