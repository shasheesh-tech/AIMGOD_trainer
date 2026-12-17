# AimGODLabX — Precision Optics Laboratory Design System

App-wide visual and UX system implemented on branch `feature/visual-upgrade` over baseline `baseline-pre-visual-upgrade` (`be3cea108cdab87f745a72ec9c27f7035e02d84a`), preserving 100% of gameplay, scoring, telemetry, AI Coach logic, Supabase RLS/auth/data, and zero database migrations.

---

## 1. Visual Architecture & Palette

- **Neutral Dark-Titanium Surface Ladder** (zero cool blue-navy tints):
  - `#0B0B0B` (`lab-void`), `#121212` (`console-well` / `lab-recess`), `#1A1A1A` (`console-surface` / `lab-chassis`), `#262626` (`lab-rule`), `#333333` (`lab-bevel`), `#6B6B6B` (`lab-muted`), `#A3A3A3` (`lab-label`), `#D9D9D9` (`lab-ink`), `#FFFFFF` (`lab-peak`).
  - Backed by space-separated RGB channel variables (`--rgb-lab-*`, `--rgb-console-*`, `--rgb-signal-*`) in `src/index.css` so Tailwind opacity modifiers (`bg-*/opacity`, `border-*/opacity`) resolve cleanly.
- **Signal & Semantic Accent Discipline**:
  - Primary Indicator Lamp: `#00F0FF` (`console-cyan`) reserved strictly for active states, keyboard focus rings, selected modes/cards, and live telemetry highlights.
  - Unified Semantic Signals: `--signal-ok: #2EE59D`, `--signal-warn: #F5B041`, `--signal-danger: #FF5C7A` across Personal Bests, deltas, warnings, interrupted runs, and hit/miss counters.

## 2. Ornament Hierarchy

1. **Hero Panels Only (`.lab-hero-frame`)**: Key-light bevel + corner registration brackets (`InstrumentPanel variant="hero"`), reserved for Dashboard Mission Command, Arena Briefing Hero, Results Verdict Hero, History Archive Hero, Protected Cloud Gate, and Gallery Modal Shells.
2. **Key Section Headers (`.lab-header-ruler`)**: Subtle tick-mark ruler along header dividers (`SectionHeader ruler`).
3. **Secondary Containers (`.lab-surface-hairline`)**: Clean neutral 1px hairline border (`InstrumentPanel variant="surface"`), avoiding corner ornament clutter.
4. **Selection Framing (`.lock-on-card`)**: Corner registration brackets only on selected cards/tabs — zero crosshair glyphs are overlaid on selection cards so Range reticle pickers stay unambiguous.

## 3. Shared UI Primitives (`src/components/ui/`)

| Component | Role |
| --- | --- |
| `PageFrame` | Responsive container (`tier="briefing" \| "standard"`) scaling cleanly across `1280`–`1440`, expanding at `1920` / `2560`, and fitting `390px` mobile without horizontal overflow. |
| `InstrumentPanel` | Surface container primitive (`hero`, `surface`, `recess`). |
| `SectionHeader` | Index/eyebrow, title, `>=13px` subtitle, optional `.lab-header-ruler`, and right status indicator pill. |
| `TelemetryReadout` | Standardized `tabular-nums` KPI readout tile with unit, compact sublabel, semantic delta `BracketChip`, optional `StyledTooltip`, and trend sparkline. |
| `BracketChip` | Technical status chip supporting `neutral`, `cyan`, `ok`, `warn`, `danger` semantic tones and optional indicator dot. |
| `StyledTooltip` | Accessible tooltip (`role="tooltip"`, `aria-describedby`, `z-[70]`) opening on hover, keyboard focus, and click/tap; dismissing cleanly on `Escape` or outside pointer interaction. |
| `TabStrip` | Accessible segmented tab strip with cyan indicator lamp and bottom hairline. |
| `ChartFrame` | Standardized chart wrapper used across Results and History telemetry plots. |
| `EmptyState` / `SkeletonPanel` | Structured empty states and shimmerless loading skeletons for Results, History, and ProtectedRoute. |

## 4. Background Engine & Arena Performance

- **Component**: `src/components/three/SpaceParticleBackground.tsx`
  - Uses deterministic jittered blue-noise particles across 3 parallax layers and a calm harmonic contour heightfield with horizon fade and central readability calming.
  - Uses pooled `Float32Array` typed buffers (zero per-frame allocations), DPR clamped `<= 1.5`, hidden-tab pause, static fallback for `prefers-reduced-motion`, and an adaptive `qualityTier` guard (`emaFrameMs > 28`).
  - Props: `intensity="medium" | "low"` (`medium` on Auth/Dashboard, `low` on Briefing/Results/History).
- **Gameplay Isolation (`src/components/layout/Shell.tsx` & `src/App.tsx`)**:
  - Background unmounts completely during active `arena` gameplay (`bgDuringGame=false`) and remounts cleanly afterward (`bgAfterGame=low`).
  - `ArenaHUD` contains zero `backdrop-filter` or heavy animated blur layers (`hudBlurCount=0`) over the live 3D WebGL canvas.

## 5. Metric Labeling & Auth Parity

- **Single Metric Source (`src/engine/metrics/definitions.ts`)**: `HistoryScreen` relabels `"Mean Reaction Speed"` to `"Mean time to kill"` (`METRIC_DEFINITIONS.meanTimeToKillLegacy`) with an accessible `StyledTooltip` clarifying spawn-to-kill vs. Results Move Reaction / Acquisition Time (underlying calculation untouched).
- **Preserved Auth & Identity**: `AimGodLogo`, `InteractiveAimGodLogo`, and `AuthPlaceholderScreen` retain their exact layout and branding; verified visually against baseline `auth_login.png` and `auth_signup.png`.

## 6. Bundle & Lazy-Loading Assessment

- **Bundle Sizes**:
  - Baseline main JS (`dist/assets/index-*.js`): `1,967.98 kB`
  - Final Phase H main JS (`dist/assets/index-DPn89Tsv.js`): `1,964.47 kB` (`537.13 kB` gzip; `-3.51 kB` below baseline)
  - CSS: `62.84 kB` (`11.92 kB` gzip); lazy chunk `ArenaPreviewStage`: `1.67 kB`.
- **Lazy-Loading Evaluation (Not Applied)**: Splitting `ResultsScreen`, `HistoryScreen`, and `CoachBriefingPanel` behind `React.lazy()` + `<Suspense>` would isolate pure React/SVG analytics views without Three.js dependencies, because those modules do not create WebGL contexts. However, doing so without preloading during `ArenaReadyScreen` introduces a network chunk fetch / fallback flash immediately after a finished match, and because the upgraded synchronous bundle is slightly smaller than baseline (`1,964.47 kB < 1,967.98 kB`), keeping them synchronous avoids post-match transition risk.

## 7. Measured Verification Results (Post-Final Edit)

- **Build & Automated Suites**:
  - `npx tsc -b`: Passed (exit code 0)
  - `npm run test:calibration`: Passed — `111` mode/preset combinations verified
  - `npm run test:coach`: Passed — `25` profiles (`50` briefing+chat payloads), `maxTokens=681 <= 1950`, `adversarial=6/6`
  - `npm run build`: Passed in `5.71s`
- **Headless Chrome Performance (`1440x900`)**:
  - Baseline Dashboard 1x CPU: `240.0 FPS` (`avg 4.17ms`, `p95 4.30ms`) -> Phase H 1x CPU: `240 FPS` (`avg 4.17ms`, `p95 4.3ms`, `359` frames)
  - Phase H Dashboard 4x CPU throttle: `37 FPS` (`avg 27.05ms`, `p95 87.5ms`, `55` frames)
  - Baseline Gameplay Arena: `173.0 FPS` (`avg 5.78ms`, `p95 8.40ms`) -> Phase H Gameplay Arena: `210.6 FPS` (`avg 4.75ms`, `p95 8.4ms`, `315` frames)
- **Multi-Viewport & Runtime Checks (`verify_phase_h.mjs`)**:
  - Verified `1280x720`, `1366x768`, `1440x900`, `1920x1080`, `2560x1440`, `1024x768`, and `390x844` with zero horizontal overflow (`scrollWidth <= clientWidth + 2`).
  - Verified live `15s` Gridshot E2E session completion -> Results -> Auth parity with `0` console errors and `0` uncaught exceptions.
  - Visual archives saved under `docs/visual-upgrade/baseline/` and `docs/visual-upgrade/after/`. See [ROLLBACK.md](./ROLLBACK.md) for instant rollback instructions.
