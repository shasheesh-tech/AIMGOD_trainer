import React from 'react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`lab-surface-hairline rounded-md px-6 py-10 text-center flex flex-col items-center justify-center gap-3 ${className}`}
    >
      {icon && (
        <div className="w-11 h-11 rounded-md console-well flex items-center justify-center text-lab-label">
          {icon}
        </div>
      )}
      <div className="space-y-1 max-w-md">
        <h3 className="text-base font-display font-bold uppercase tracking-wide text-lab-peak">
          {title}
        </h3>
        <p className="text-[13px] font-sans text-lab-label leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
};
