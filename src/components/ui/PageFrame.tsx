import React from 'react';

export type PageFrameTier = 'workspace' | 'standard' | 'briefing';

interface PageFrameProps {
  children: React.ReactNode;
  tier?: PageFrameTier;
  className?: string;
}

const TIER_CLASSES: Record<PageFrameTier, string> = {
  // Primary multi-pane workspaces expand thoughtfully at 1920 / 2560 without squeezing 1280–1440
  workspace: 'max-w-[1440px] min-[1800px]:max-w-[1640px] min-[2300px]:max-w-[1780px]',
  // Structured analytical dashboards (Results, History) align cleanly with Header tiers
  standard: 'max-w-[1360px] min-[1800px]:max-w-[1560px] min-[2300px]:max-w-[1680px]',
  // Focused pre-flight staging
  briefing: 'max-w-[1040px] min-[1800px]:max-w-[1160px]',
};

/**
 * Unified container width tiers and responsive gutters shared across the entire platform.
 */
export const PageFrame: React.FC<PageFrameProps> = ({
  children,
  tier = 'workspace',
  className = '',
}) => {
  return (
    <div className={`w-full mx-auto ${TIER_CLASSES[tier]} ${className}`}>
      {children}
    </div>
  );
};
