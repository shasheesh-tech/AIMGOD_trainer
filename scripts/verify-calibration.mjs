import { build } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outFile = path.join(os.tmpdir(), 'aimgod_feasibility_check.mjs');

await build({
  entryPoints: ['src/engine/rating/feasibility.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: outFile,
  logLevel: 'silent',
});

const mod = await import(pathToFileURL(outFile).href);
const result = mod.runCalibrationFeasibilityChecks();

if (!result.ok) {
  console.error(
    `Calibration feasibility check FAILED (${result.failures.length} violations across ${result.checkedCombinations} combinations):`
  );
  for (const f of result.failures) {
    console.error('  -', f);
  }
  process.exit(1);
}

console.log(
  `Calibration feasibility PASSED: ${result.checkedCombinations} mode/preset combinations verified.`
);
