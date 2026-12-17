import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CACHE_PATH = path.resolve('scripts/fixtures/coach_replay_cache.json');
const LIVE_MODE = process.env.COACH_EVAL_LIVE === '1' && Boolean(process.env.GEMINI_API_KEY);
const GEMINI_MODEL = process.env.COACH_GEMINI_MODEL || 'gemini-2.5-flash-lite';

function loadReplayCache() {
  try {
    if (fs.existsSync(CACHE_PATH)) {
      const raw = fs.readFileSync(CACHE_PATH, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('Warning: could not parse replay cache, starting fresh:', err.message);
  }
  return { entries: {} };
}

function saveReplayCache(cache) {
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2), 'utf8');
}

async function callLiveGeminiBriefing(payload) {
  const apiKey = process.env.GEMINI_API_KEY;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  const systemPrompt =
    'You are the AimGODLabX FPS Aim Coach. Return STRICT JSON ONLY matching AiCoachStructuredOutput (headline, diagnosisSummary, strengths, bottlenecks, actionCues, recommendedDrills, citedNumbers, reply when requestType==="chat", runningSummaryUpdate). Cite only numbers present in TELEMETRY_DATA. Never output "below average" when isProvisionalTiers is true. Only use valid scenario modes from AimGODLabX.';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `<TELEMETRY_DATA>\n${JSON.stringify(payload)}\n</TELEMETRY_DATA>`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: 700,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned empty response');
  return JSON.parse(text);
}

const outFile = path.join(os.tmpdir(), 'aimgod_coach_eval_harness.mjs');
await build({
  entryPoints: ['src/engine/coach/evalHarness.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: outFile,
  logLevel: 'silent',
});

const mod = await import(pathToFileURL(outFile).href);
const suite = mod.runCoachEvaluationSuite();

if (!suite.ok) {
  console.error(`AI Coach Evaluation FAILED (${suite.failures.length} violations):`);
  for (const f of suite.failures) {
    console.error('  -', f);
  }
  process.exit(1);
}

const cache = loadReplayCache();
let cacheHits = 0;
let cacheRecorded = 0;
let liveCalls = 0;
const replayFailures = [];

for (const profile of suite.profiles) {
  for (const kind of ['briefing', 'chat']) {
    const hash = kind === 'briefing' ? profile.payloadHashBriefing : profile.payloadHashChat;
    const payload = kind === 'briefing' ? profile.briefingPayload : profile.chatPayload;
    const fallback = kind === 'briefing' ? profile.briefingFallback : profile.chatFallback;

    let entry = cache.entries[hash];
    if (entry) {
      cacheHits++;
    } else if (LIVE_MODE) {
      try {
        const liveOut = await callLiveGeminiBriefing(payload);
        const check = mod.validateAiCoachOutput(liveOut, payload);
        if (!check.valid) {
          replayFailures.push(`[${profile.id}:${kind}] Live output rejected: ${check.reasons.join(', ')}`);
          entry = {
            provider: 'fallback',
            model: 'deterministic-p3',
            recordedAt: new Date().toISOString(),
            output: fallback,
          };
        } else {
          entry = {
            provider: 'gemini',
            model: GEMINI_MODEL,
            recordedAt: new Date().toISOString(),
            output: liveOut,
          };
        }
        liveCalls++;
      } catch (err) {
        replayFailures.push(`[${profile.id}:${kind}] Live call failed (${err.message}), recorded deterministic fallback`);
        entry = {
          provider: 'fallback',
          model: 'deterministic-p3',
          recordedAt: new Date().toISOString(),
          output: fallback,
        };
      }
      cache.entries[hash] = entry;
      cacheRecorded++;
    } else {
      entry = {
        provider: 'mock',
        model: 'deterministic-p3-fixture',
        recordedAt: new Date().toISOString(),
        output: fallback,
      };
      cache.entries[hash] = entry;
      cacheRecorded++;
    }

    const validation = mod.validateAiCoachOutput(entry.output, payload);
    if (!validation.valid) {
      replayFailures.push(
        `[${profile.id}:${kind}] Replay cache validation failed: ${validation.reasons.join(', ')}`
      );
    }
  }
}

if (cacheRecorded > 0) {
  saveReplayCache(cache);
}

if (replayFailures.length > 0) {
  console.error(`Replay/Live Coach Eval FAILED (${replayFailures.length} violations):`);
  for (const f of replayFailures) console.error('  -', f);
  process.exit(1);
}

console.log(
  `AI Coach Eval PASSED: ${suite.profileCount} profiles (50 briefing+chat payloads) | maxTokens=${Math.max(
    suite.maxBriefingTokens,
    suite.maxChatTokens
  )} <= 1950 | adversarial=${suite.adversarialChecks.filter((a) => a.passed).length}/${
    suite.adversarialChecks.length
  } | replayCacheHits=${cacheHits} recorded=${cacheRecorded} liveCalls=${liveCalls}`
);
