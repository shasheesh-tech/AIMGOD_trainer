import React from 'react';

export type InstrumentPanelVariant = 'hero' | 'surface' | 'recess';

interface InstrumentPanelProps {
  children: React.ReactNode;
  variant?: InstrumentPanelVariant;
  selected?: boolean;
  className?: string;
  as?: 'div' | 'section' | 'article';
  ariaLabel?: string;
}

/**
 * Precision Optics Laboratory surface primitive.
 * - hero: top-left key-light bevel + corner registration brackets (reserved for hero panels only)
 * - surface: clean neutral hairline frame (zero corner ornament clutter)
 * - recess: inset optical bay well (#121212)
 */
export const InstrumentPanel: React.FC<InstrumentPanelProps> = ({
  children,
  variant = 'surface',
  selected = false,
  className = '',
  as: Tag = 'div',
  ariaLabel,
}) => {
  const baseClass =
    variant === 'hero'
      ? 'lab-hero-frame rounded-md'
      : variant === 'recess'
        ? 'console-well rounded-md'
        : selected
          ? 'console-card-selected rounded-md'
          : 'lab-surface-hairline rounded-md';

  return (
    <Tag aria-label={ariaLabel} className={`${baseClass} ${className}`}>
      {children}
    </Tag>
  );
};
