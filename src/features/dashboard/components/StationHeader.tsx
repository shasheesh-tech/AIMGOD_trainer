import React from 'react';
import { SectionHeader } from '../../../components/ui/SectionHeader';

interface StationHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  statusLabel: string;
  statusValue: string;
  headerAction?: React.ReactNode;
  titleClassName?: string;
}

/**
 * Unified Optics Laboratory station header with subtle top calibration tick ruler.
 */
export const StationHeader: React.FC<StationHeaderProps> = ({
  eyebrow,
  title,
  description,
  statusLabel,
  statusValue,
  headerAction,
  titleClassName,
}) => {
  const parts = eyebrow.split('/').map((s) => s.trim());
  const index = parts.length > 1 ? parts[0] : undefined;
  const label = parts.length > 1 ? parts.slice(1).join(' / ') : eyebrow;

  return (
    <SectionHeader
      index={index}
      eyebrow={label}
      title={title}
      description={description}
      statusLabel={statusLabel}
      statusValue={statusValue}
      headerAction={headerAction}
      titleClassName={titleClassName}
      ruler
    />
  );
};
