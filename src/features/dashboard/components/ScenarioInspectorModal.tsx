import React, { useEffect, useState } from 'react';
import { Code2, Play, X } from 'lucide-react';
import { DifficultyPreset, ShootingMode } from '../../../types';
import { getAllScenarios, getScenarioModifiers } from '../../../engine/scenarios/registry';
import { Button } from '../../../components/ui/Button';

interface ScenarioInspectorModalProps {
  open: boolean;
  onClose: () => void;
  currentMode: ShootingMode;
  currentDifficulty: DifficultyPreset;
  onLaunchScenario: (mode: ShootingMode, difficulty: DifficultyPreset, seed?: number) => void;
}

/**
 * Dev-only Scenario Inspector (`import.meta.env.DEV` only).
 * Inspects typed spawn patterns, motion rules, scoring weights, and launches deterministic seeded runs.
 */
export const ScenarioInspectorModal: React.FC<ScenarioInspectorModalProps> = ({
  open,
  onClose,
  currentMode,
  currentDifficulty,
  onLaunchScenario,
}) => {
  const scenarios = getAllScenarios();
  const [selectedId, setSelectedId] = useState<ShootingMode>(currentMode);
  const [preset, setPreset] = useState<DifficultyPreset>(currentDifficulty);
  const [seedInput, setSeedInput] = useState<string>('1337');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const active = scenarios.find((s) => s.id === selectedId) ?? scenarios[0];
  const mods = getScenarioModifiers(active, preset);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dev Scenario Inspector"
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] rounded-md lab-hero-frame bg-[#0E0E0E] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-lab-rule lab-header-ruler bg-[#121212] flex items-center justify-between">
          <div className="flex items-center gap-2 text-console-cyan font-mono text-xs uppercase tracking-wider font-bold">
            <Code2 className="w-4 h-4" />
            <span>DEV SCENARIO INSPECTOR ({scenarios.length} SCENARIOS)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="p-1.5 rounded-md border border-lab-bevel bg-console-well text-lab-label hover:text-lab-peak cursor-pointer console-focus"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 bg-[#0B0B0B]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value as ShootingMode)}
              className="bg-console-well border border-lab-bevel focus:border-console-cyan rounded-md px-3 py-2 text-xs font-mono text-lab-peak outline-none"
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.category.toUpperCase()}] {s.name} ({s.id})
                </option>
              ))}
            </select>

            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as DifficultyPreset)}
              className="bg-console-well border border-lab-bevel focus:border-console-cyan rounded-md px-3 py-2 text-xs font-mono text-lab-peak outline-none"
            >
              <option value="easy">Preset: Easy</option>
              <option value="standard">Preset: Standard</option>
              <option value="hard">Preset: Hard</option>
            </select>

            <input
              type="text"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="Deterministic seed (optional)"
              className="bg-console-well border border-lab-bevel focus:border-console-cyan rounded-md px-3 py-2 text-xs font-mono text-lab-peak outline-none"
            />
          </div>

          <pre className="p-4 rounded console-well text-[11px] font-mono text-console-text overflow-x-auto leading-relaxed">
            {JSON.stringify(
              {
                id: active.id,
                category: active.category,
                subcategory: active.subcategory,
                isLegacyPreserved: active.isLegacyPreserved,
                isBenchmarkEligible: active.isBenchmarkEligible,
                spawnPattern: active.spawnPattern,
                behavior: active.behavior,
                baseCount: active.baseCount,
                effectiveRadiusScale: Number((active.radiusScale * mods.sizeMult).toFixed(3)),
                effectiveSpeedRange: active.speedRange.map((v) =>
                  Number((v * mods.speedMult).toFixed(2))
                ),
                respawn: active.respawn,
                lifetimeMs: active.lifetimeMs,
                hp: active.hp,
                decoyChance: active.decoyChance,
                hasCoverPillars: active.hasCoverPillars,
                skillWeights: active.skillWeights,
                scoring: active.scoring,
              },
              null,
              2
            )}
          </pre>

          <div className="flex justify-end gap-2">
            <Button
              variant="primary"
              size="sm"
              icon={<Play className="w-3.5 h-3.5 fill-current" />}
              onClick={() => {
                const parsedSeed = seedInput ? Number(seedInput) : undefined;
                onLaunchScenario(active.id, preset, parsedSeed);
                onClose();
              }}
            >
              Launch Seeded Preview
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
