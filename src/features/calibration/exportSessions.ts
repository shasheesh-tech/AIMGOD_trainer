import { computeRatingFromSession } from '../../engine/rating/thresholds';
import { SessionResult } from '../../types';

export interface CalibrationExportRow {
  id: string;
  createdAt: string;
  mode: string;
  category: string;
  durationSec: number;
  difficulty: string;
  targetDiameterMm: number;
  scoringVersion: number;
  rawScore: number;
  hits: number;
  misses: number;
  totalShots: number;
  accuracyPct: number;
  hitsPerSec: number;
  medianHitIntervalMs: number | null;
  medianTtkMs: number | null;
  avgTargetAgeMs: number;
  accuracyFactor: number;
  sizeDiffMult: number;
  speedDiffMult: number;
  ttlDiffMult: number;
  difficultyMultiplier: number;
  effectiveValue: number;
  effectiveLabel: string;
  rating0to100: number;
  tier: string;
}

export function buildCalibrationExportRows(sessions: SessionResult[]): CalibrationExportRow[] {
  return sessions.map((s) => {
    const computed = computeRatingFromSession(s);
    const b = computed.breakdown;
    const hps = Number((s.hits / Math.max(1, s.config.duration)).toFixed(3));
    return {
      id: s.id,
      createdAt: s.createdAt,
      mode: s.config.mode,
      category: s.category ?? 'unknown',
      durationSec: s.config.duration,
      difficulty: b.difficultyPreset,
      targetDiameterMm: b.targetDiameterMm,
      scoringVersion: s.scoringVersion ?? 1,
      rawScore: s.score,
      hits: s.hits,
      misses: s.misses,
      totalShots: s.totalShots,
      accuracyPct: s.accuracy,
      hitsPerSec: hps,
      medianHitIntervalMs:
        s.computedMetrics?.medianHitIntervalMs ?? s.modeMetrics?.avgTimeBetweenHitsMs ?? null,
      medianTtkMs: s.computedMetrics?.medianTtkMs ?? null,
      avgTargetAgeMs: s.avgReactionTimeMs,
      accuracyFactor: b.accuracyFactor,
      sizeDiffMult: b.sizeDiffMult,
      speedDiffMult: b.speedDiffMult,
      ttlDiffMult: b.ttlDiffMult,
      difficultyMultiplier: b.difficultyMultiplier,
      effectiveValue: b.adjustedValue,
      effectiveLabel: b.adjustedLabel,
      rating0to100: computed.rating,
      tier: computed.tier,
    };
  });
}

function escapeCsvCell(val: string | number | null): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCalibrationCsv(sessions: SessionResult[], filename = 'aimgod_calibration_sessions.csv'): void {
  const rows = buildCalibrationExportRows(sessions);
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]) as (keyof CalibrationExportRow)[];
  const lines = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escapeCsvCell(r[h])).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}

export function downloadCalibrationJson(sessions: SessionResult[], filename = 'aimgod_calibration_sessions.json'): void {
  const rows = buildCalibrationExportRows(sessions);
  const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8;' });
  triggerDownload(blob, filename);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
