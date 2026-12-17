import React from 'react';
import { StyledTooltip } from './StyledTooltip';
import { BracketChip, SignalTone } from './BracketChip';

interface TelemetryReadoutProps {
  label: string;
  value: string | number;
  unit?: string;
  sub?: string;
  tooltipTitle?: string;
  tooltipContent?: string;
  deltaText?: string;
  deltaTone?: SignalTone;
  accent?: boolean;
  sparkline?: React.ReactNode;
  className?: string;
}

/**
 * Standardized telemetry readout tile:
 * tabular-nums numeric hero + compact unit + optional accessible tooltip & semantic delta chip.
 */
export const TelemetryReadout: React.FC<TelemetryReadoutProps> = ({
  label,
  value,
  unit,
  sub,
  tooltipTitle,
  tooltipContent,
  deltaText,
  deltaTone = 'neutral',
  accent = false,
  sparkline,
  className = '',
}) => {
  return (
    <div
      className={`lab-surface-hairline rounded-md p-3.5 flex flex-col justify-between gap-2 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center text-[11px] font-mono uppercase tracking-wider text-lab-label">
          <span>{label}</span>
          {tooltipContent && (
            <StyledTooltip label={tooltipTitle ?? label} content={tooltipContent} />
          )}
        </div>
        {deltaText && <BracketChip tone={deltaTone}>{deltaText}</BracketChip>}
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1">
            <span
              className={`text-xl sm:text-2xl font-display font-bold tabular-nums tracking-tight ${
                accent ? 'text-console-cyan' : 'text-lab-peak'
              }`}
            >
              {value}
            </span>
            {unit && (
              <span className="text-[11px] font-mono text-lab-label">{unit}</span>
            )}
          </div>
          {sub && (
            <div className="text-[11px] font-mono text-lab-label mt-0.5 truncate">
              {sub}
            </div>
          )}
        </div>
        {sparkline}
      </div>
    </div>
  );
};
