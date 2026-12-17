import React from 'react';

interface SkeletonPanelProps {
  rows?: number;
  className?: string;
}

export const SkeletonPanel: React.FC<SkeletonPanelProps> = ({
  rows = 3,
  className = '',
}) => {
  return (
    <div
      aria-busy="true"
      aria-label="Loading content"
      className={`lab-surface-hairline rounded-md p-5 space-y-3 ${className}`}
    >
      <div className="h-3.5 w-36 rounded bg-lab-rule/80 animate-pulse" />
      <div className="h-6 w-2/3 rounded bg-lab-rule/60 animate-pulse" />
      <div className="space-y-2 pt-1">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-3 rounded bg-lab-rule/50 animate-pulse"
            style={{ width: `${92 - i * 12}%` }}
          />
        ))}
      </div>
    </div>
  );
};
