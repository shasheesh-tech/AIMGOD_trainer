import React, { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface StyledTooltipProps {
  label?: string;
  content: string;
  children?: React.ReactNode;
  placement?: 'top' | 'bottom';
  className?: string;
}

/**
 * Accessible laboratory tooltip:
 * - Opens on hover, keyboard focus, or tap/click (touch-safe).
 * - Dismisses cleanly with Escape or outside tap/focus loss.
 * - Never relies solely on hover or native browser title attributes.
 */
export const StyledTooltip: React.FC<StyledTooltipProps> = ({
  label,
  content,
  children,
  placement = 'top',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const posClass =
    placement === 'bottom'
      ? 'top-full left-1/2 -translate-x-1/2 mt-2'
      : 'bottom-full left-1/2 -translate-x-1/2 mb-2';

  return (
    <span
      ref={rootRef}
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-describedby={open ? tooltipId : undefined}
        aria-expanded={open}
        aria-label={label ? `Metric info: ${label}` : 'Metric explanation'}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onFocus={() => setOpen(true)}
        onBlur={(e) => {
          if (rootRef.current && !rootRef.current.contains(e.relatedTarget as Node)) {
            setOpen(false);
          }
        }}
        className="inline-flex items-center justify-center ml-1.5 text-lab-label hover:text-console-cyan focus-visible:text-console-cyan transition-colors cursor-pointer rounded-sm console-focus"
      >
        {children ?? <HelpCircle className="w-3.5 h-3.5" />}
      </button>

      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className={`absolute pointer-events-auto z-[70] w-64 whitespace-normal normal-case tracking-normal px-3 py-2.5 rounded bg-[#141414] border border-lab-bevel text-left text-xs font-sans text-lab-ink leading-relaxed shadow-[0_12px_30px_rgba(0,0,0,0.85)] ${posClass}`}
        >
          {label && (
            <span className="block font-mono text-[11px] uppercase tracking-wider text-console-cyan mb-1">
              {label}
            </span>
          )}
          <span className="block">{content}</span>
        </span>
      )}
    </span>
  );
};
