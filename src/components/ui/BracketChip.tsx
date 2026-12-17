import React from 'react';

export type SignalTone = 'neutral' | 'cyan' | 'ok' | 'warn' | 'danger';

interface BracketChipProps {
  children: React.ReactNode;
  tone?: SignalTone;
  dot?: boolean;
  pulse?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<SignalTone, string> = {
  neutral: 'bg-lab-recess text-lab-ink border-lab-bevel',
  cyan: 'bg-lab-recess text-console-cyan border-console-cyan/40',
  ok: 'bg-signal-ok-dim text-signal-ok border-[var(--signal-ok-border)]',
  warn: 'bg-signal-warn-dim text-signal-warn border-[var(--signal-warn-border)]',
  danger: 'bg-signal-danger-dim text-signal-danger border-[var(--signal-danger-border)]',
};

const DOT_CLASSES: Record<SignalTone, string> = {
  neutral: 'bg-lab-label',
  cyan: 'bg-console-cyan',
  ok: 'bg-signal-ok',
  warn: 'bg-signal-warn',
  danger: 'bg-signal-danger',
};

/**
 * Unified semantic status chip consuming the single semantic token palette.
 */
export const BracketChip: React.FC<BracketChipProps> = ({
  children,
  tone = 'neutral',
  dot = false,
  pulse = false,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm border font-mono text-[11px] font-medium tracking-wide ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]} ${
            pulse ? 'animate-pulse' : ''
          }`}
        />
      )}
      {children}
    </span>
  );
};
