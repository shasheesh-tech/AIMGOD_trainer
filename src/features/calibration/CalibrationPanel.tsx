import React, { useMemo, useState } from 'react';
import { Copy, Download, RotateCcw } from 'lucide-react';
import { ReferenceRateProfile } from '../../config/analyticsConfig';
import { getAllScenarios } from '../../engine/scenarios/registry';
import {
  computeRatingFromSession,
  getProvisionalModeTiers,
  getReferenceProfile,
} from '../../engine/rating/thresholds';
import { SessionResult, ShootingMode } from '../../types';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { BracketChip } from '../../components/ui/BracketChip';
import { Button } from '../../components/ui/Button';
import { downloadCalibrationCsv, downloadCalibrationJson } from './exportSessions';

interface CalibrationPanelProps {
  sessions: SessionResult[];
}

export const CalibrationPanel: React.FC<CalibrationPanelProps> = ({ sessions }) => {
  const scenarios = useMemo(() => getAllScenarios(), []);
  const defaultMode: ShootingMode = sessions[0]?.config.mode ?? 'gridshot';

  const [selectedMode, setSelectedMode] = useState<ShootingMode>(defaultMode);
  const { isTracking, profile: baseProfile } = useMemo(
    () => getReferenceProfile(selectedMode),
    [selectedMode]
  );

  const [draftProfile, setDraftProfile] = useState<ReferenceRateProfile>(baseProfile);
  const [copied, setCopied] = useState(false);

  const handleSelectMode = (mode: ShootingMode) => {
    setSelectedMode(mode);
    setDraftProfile(getReferenceProfile(mode).profile);
    setCopied(false);
  };

  const handleFieldChange = (field: keyof ReferenceRateProfile, valStr: string) => {
    const num = Number(valStr);
    if (!Number.isFinite(num)) return;
    setDraftProfile((prev) => ({ ...prev, [field]: num }));
  };

  const modeSessions = useMemo(
    () => sessions.filter((s) => s.config.mode === selectedMode),
    [sessions, selectedMode]
  );

  const previewBands = useMemo(
    () => getProvisionalModeTiers(selectedMode, draftProfile, 'standard'),
    [selectedMode, draftProfile]
  );

  const snippetText = `${selectedMode}: { casual: ${draftProfile.casual}, average: ${draftProfile.average}, good: ${draftProfile.good}, great: ${draftProfile.great}, elite: ${draftProfile.elite} },`;

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(snippetText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-4">
      <InstrumentPanel variant="surface" className="p-5 space-y-5">
        <SectionHeader
          eyebrow="DEV TELEMETRY LAB"
          title="Dev Calibration Sandbox & Session Export"
          description="Adjust rate/alignment thresholds locally against stored runs without altering raw scores, then copy into src/config/analyticsConfig.ts."
          ruler
          className="-mx-5 -mt-5"
          headerAction={
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={<Download className="w-3.5 h-3.5 text-console-cyan" />}
                onClick={() => downloadCalibrationCsv(sessions)}
                disabled={sessions.length === 0}
              >
                Export CSV ({sessions.length})
              </Button>
              <Button
                variant="outline"
                size="sm"
                icon={<Download className="w-3.5 h-3.5 text-lab-ink" />}
                onClick={() => downloadCalibrationJson(sessions)}
                disabled={sessions.length === 0}
              >
                Export JSON
              </Button>
            </div>
          }
        />

        {/* Mode Selector & Profile Inputs */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4">
            <label
              htmlFor="calib-mode-select"
              className="block text-[11px] font-mono uppercase tracking-wider text-lab-label mb-1.5"
            >
              Mode to Calibrate
            </label>
            <select
              id="calib-mode-select"
              value={selectedMode}
              onChange={(e) => handleSelectMode(e.target.value as ShootingMode)}
              className="w-full bg-console-well border border-lab-bevel focus:border-console-cyan rounded-md px-3 py-2 text-xs font-mono text-lab-peak outline-none cursor-pointer console-focus"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.category}) — {sessions.filter((r) => r.config.mode === s.id).length} runs
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(
              [
                { key: 'casual', label: 'Casual (Silver 35)' },
                { key: 'average', label: 'Average (Gold 50)' },
                { key: 'good', label: 'Good (Plat 65)' },
                { key: 'great', label: 'Great (Dia 78)' },
                { key: 'elite', label: 'Elite (Mast 90)' },
              ] as const
            ).map((f) => (
              <div key={f.key}>
                <label className="block text-[11px] font-mono uppercase text-lab-label mb-1 truncate">
                  {f.label}
                </label>
                <input
                  type="number"
                  step={isTracking ? 1 : 0.05}
                  value={draftProfile[f.key]}
                  onChange={(e) => handleFieldChange(f.key, e.target.value)}
                  className="w-full bg-console-well border border-lab-bevel focus:border-console-cyan rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-lab-peak outline-none console-focus"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Tier Ladder Preview Strip + Copy Snippet */}
        <InstrumentPanel variant="recess" className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-lab-label uppercase tracking-wider">
              Tier Ladder ({isTracking ? 'Adj. On-Target %' : 'Effective Hits/Sec'})
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                icon={<RotateCcw className="w-3 h-3" />}
                onClick={() => setDraftProfile(baseProfile)}
              >
                Reset
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Copy className="w-3 h-3 text-console-cyan" />}
                onClick={handleCopySnippet}
              >
                {copied ? 'Copied!' : 'Copy Config Snippet'}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 text-center text-[11px] font-mono">
            {previewBands.map((b) => (
              <div key={b.tier} className="p-2.5 rounded-md bg-lab-void border border-lab-rule">
                <div className="text-lab-label uppercase">{b.tier}</div>
                <div className="text-lab-peak font-bold tabular-nums mt-0.5">
                  {b.thresholdValue}
                  {b.unit === '%' ? '%' : '/s'}
                </div>
                <div className="text-[11px] text-console-cyan tabular-nums">{b.ratingValue} pts</div>
              </div>
            ))}
          </div>

          <code className="block text-[11px] font-mono text-lab-label bg-lab-void px-3 py-2 rounded-md border border-lab-rule overflow-x-auto">
            {snippetText}
          </code>
        </InstrumentPanel>

        {/* Recorded Sessions Recomputed Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono border-collapse">
            <thead>
              <tr className="border-b border-lab-rule text-lab-label uppercase text-[11px]">
                <th className="py-2.5 pr-3">Date</th>
                <th className="py-2.5 pr-3">Config</th>
                <th className="py-2.5 pr-3">Raw Score</th>
                <th className="py-2.5 pr-3">Rate / Align</th>
                <th className="py-2.5 pr-3">Diff Mult</th>
                <th className="py-2.5 pr-3">Eff. Metric</th>
                <th className="py-2.5 pr-3">Current Rating</th>
                <th className="py-2.5 pr-3 text-console-cyan">Preview Rating</th>
              </tr>
            </thead>
            <tbody>
              {modeSessions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-lab-label">
                    No stored sessions found for {selectedMode}.
                  </td>
                </tr>
              ) : (
                modeSessions.map((s) => {
                  const cur = computeRatingFromSession(s);
                  const prev = computeRatingFromSession(s, draftProfile);
                  return (
                    <tr key={s.id} className="border-b border-lab-rule/60 text-lab-ink">
                      <td className="py-2.5 pr-3 whitespace-nowrap text-lab-label">
                        {new Date(s.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">
                        {s.config.duration}s &bull; {cur.breakdown.targetDiameterMm}mm &bull;{' '}
                        {cur.breakdown.difficultyPreset}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">
                        {s.score.toLocaleString()}{' '}
                        <BracketChip tone="neutral">v{s.scoringVersion ?? 1}</BracketChip>
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">
                        {cur.breakdown.method === 'tracking_alignment'
                          ? `${cur.breakdown.observedValue.toFixed(1)}%`
                          : `${cur.breakdown.observedValue.toFixed(2)}/s (${cur.breakdown.accuracyPct.toFixed(1)}%)`}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">
                        {cur.breakdown.difficultyMultiplier.toFixed(2)}x
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-lab-peak tabular-nums">
                        {cur.breakdown.adjustedValue.toFixed(2)}
                        {cur.breakdown.method === 'tracking_alignment' ? '%' : '/s'}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">
                        {cur.rating}/100 ({cur.tier})
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-console-cyan tabular-nums">
                        {prev.rating}/100 ({prev.tier})
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </InstrumentPanel>
    </div>
  );
};
