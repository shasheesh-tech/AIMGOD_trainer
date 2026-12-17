import React, { useMemo, useState } from 'react';
import { Copy, Download, RotateCcw, Sliders } from 'lucide-react';
import { ReferenceRateProfile } from '../../config/analyticsConfig';
import { getAllScenarios } from '../../engine/scenarios/registry';
import {
  computeRatingFromSession,
  getProvisionalModeTiers,
  getReferenceProfile,
} from '../../engine/rating/thresholds';
import { SessionResult, ShootingMode } from '../../types';
import { Card } from '../../components/ui/Card';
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
      <Card className="bg-[#0B0B0B]/90 border-[#262932] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2129] pb-3">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-[#22D3EE] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" />
              Dev Calibration Sandbox & Session Export
            </div>
            <p className="text-[11px] font-mono text-[#6B6B6B]">
              Adjust rate/alignment thresholds locally against your stored sessions without altering raw scores, then copy the snippet into src/config/analyticsConfig.ts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadCalibrationCsv(sessions)}
              disabled={sessions.length === 0}
              className="px-2.5 py-1.5 rounded bg-[#14161B] border border-[#333333] hover:border-[#22D3EE] text-[11px] font-mono text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 text-[#22D3EE]" />
              Export CSV ({sessions.length})
            </button>
            <button
              type="button"
              onClick={() => downloadCalibrationJson(sessions)}
              disabled={sessions.length === 0}
              className="px-2.5 py-1.5 rounded bg-[#14161B] border border-[#333333] hover:border-[#22D3EE] text-[11px] font-mono text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 text-[#D9D9D9]" />
              Export JSON
            </button>
          </div>
        </div>

        {/* Mode Selector & Profile Sliders */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4">
            <label
              htmlFor="calib-mode-select"
              className="block text-[10px] font-mono uppercase text-[#9FA4AE] mb-1"
            >
              Mode to Calibrate
            </label>
            <select
              id="calib-mode-select"
              value={selectedMode}
              onChange={(e) => handleSelectMode(e.target.value as ShootingMode)}
              className="w-full bg-[#14161B] border border-[#333333] focus:border-[#22D3EE] rounded px-2.5 py-2 text-xs font-mono text-white outline-none"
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
                <label className="block text-[9px] font-mono uppercase text-[#6B6B6B] mb-1">
                  {f.label}
                </label>
                <input
                  type="number"
                  step={isTracking ? 1 : 0.05}
                  value={draftProfile[f.key]}
                  onChange={(e) => handleFieldChange(f.key, e.target.value)}
                  className="w-full bg-[#14161B] border border-[#333333] focus:border-[#22D3EE] rounded px-2 py-1.5 text-xs font-mono text-white outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Tier Ladder Preview Strip + Copy Snippet */}
        <div className="p-3 rounded bg-[#14161B] border border-[#22252D] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
            <span className="text-[#9FA4AE] uppercase">
              Tier Ladder ({isTracking ? 'Adj. On-Target %' : 'Effective Hits/Sec'})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDraftProfile(baseProfile)}
                className="inline-flex items-center gap-1 text-[#9FA4AE] hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0B0B0B] border border-[#333333] hover:border-[#22D3EE] text-[#22D3EE] cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {copied ? 'Copied!' : 'Copy Config Snippet'}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 text-center text-[10px] font-mono">
            {previewBands.map((b) => (
              <div key={b.tier} className="p-2 rounded bg-[#0B0B0B] border border-[#262932]">
                <div className="text-[#6B6B6B] uppercase">{b.tier}</div>
                <div className="text-white font-bold mt-0.5">
                  {b.thresholdValue}
                  {b.unit === '%' ? '%' : '/s'}
                </div>
                <div className="text-[9px] text-[#22D3EE]">{b.ratingValue} pts</div>
              </div>
            ))}
          </div>
          <code className="block text-[10px] font-mono text-[#9FA4AE] bg-[#0B0B0B] px-2.5 py-1.5 rounded border border-[#22252D] overflow-x-auto">
            {snippetText}
          </code>
        </div>

        {/* Recorded Sessions Recomputed Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono border-collapse">
            <thead>
              <tr className="border-b border-[#22252D] text-[#6B6B6B] uppercase text-[10px]">
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Config</th>
                <th className="py-2 pr-3">Raw Score</th>
                <th className="py-2 pr-3">Rate / Align</th>
                <th className="py-2 pr-3">Diff Mult</th>
                <th className="py-2 pr-3">Eff. Metric</th>
                <th className="py-2 pr-3">Current Rating</th>
                <th className="py-2 pr-3 text-[#22D3EE]">Preview Rating</th>
              </tr>
            </thead>
            <tbody>
              {modeSessions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-[#6B6B6B]">
                    No stored sessions found for {selectedMode}.
                  </td>
                </tr>
              ) : (
                modeSessions.map((s) => {
                  const cur = computeRatingFromSession(s);
                  const prev = computeRatingFromSession(s, draftProfile);
                  return (
                    <tr key={s.id} className="border-b border-[#191C23] text-[#D9D9D9]">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {new Date(s.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {s.config.duration}s • {cur.breakdown.targetDiameterMm}mm • {cur.breakdown.difficultyPreset}
                      </td>
                      <td className="py-2 pr-3">
                        {s.score.toLocaleString()} (v{s.scoringVersion ?? 1})
                      </td>
                      <td className="py-2 pr-3">
                        {cur.breakdown.method === 'tracking_alignment'
                          ? `${cur.breakdown.observedValue.toFixed(1)}%`
                          : `${cur.breakdown.observedValue.toFixed(2)}/s (${cur.breakdown.accuracyPct.toFixed(1)}%)`}
                      </td>
                      <td className="py-2 pr-3">{cur.breakdown.difficultyMultiplier.toFixed(2)}x</td>
                      <td className="py-2 pr-3 font-semibold text-white">
                        {cur.breakdown.adjustedValue.toFixed(2)}
                        {cur.breakdown.method === 'tracking_alignment' ? '%' : '/s'}
                      </td>
                      <td className="py-2 pr-3">
                        {cur.rating}/100 ({cur.tier})
                      </td>
                      <td className="py-2 pr-3 font-bold text-[#22D3EE]">
                        {prev.rating}/100 ({prev.tier})
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
